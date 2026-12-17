"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAdminUserId } from "@/lib/auth/admin";
import {
  getOrderForUpdate,
  recordOrderEvent,
  refundOrder,
  releaseOrderPayout,
  transitionOrder,
} from "@/lib/orders/service";
import {
  canReportProblem,
  PROBLEM_DESCRIPTION_MAX,
  PROBLEM_DESCRIPTION_MIN,
  PROBLEM_PHOTOS_BUCKET,
  PROBLEM_PHOTOS_MAX,
  PROBLEM_REASONS,
  SELLER_RESPONSE_MAX,
} from "@/lib/orders/problem-reports";
import {
  notifyOpsProblemReport,
  notifyReceiptConfirmed,
} from "@/lib/email/order-emails";

type ActionResult = { success: true } | { error: string };

async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

function revalidateOrder(orderId: string) {
  revalidatePath(`/dashboard/orders/${orderId}`);
  revalidatePath("/dashboard/orders");
  revalidatePath("/dashboard/sales");
  revalidatePath(`/ops/orders/${orderId}`);
  revalidatePath("/ops");
}

const orderIdSchema = z.string().uuid();

export async function confirmReceipt(orderId: string): Promise<ActionResult> {
  const userId = await currentUserId();
  if (!userId) return { error: "Unauthorized" };
  if (!orderIdSchema.safeParse(orderId).success) return { error: "Invalid request" };

  const order = await getOrderForUpdate(orderId);
  if (!order || order.buyer_id !== userId) return { error: "Order not found" };
  if (order.status !== "delivered" || order.released_at) {
    return { error: "Only delivered orders can be confirmed." };
  }
  if (order.buyer_confirmed_at) return { error: "You already confirmed this order." };

  const now = new Date();
  const fields: Record<string, unknown> = { buyer_confirmed_at: now.toISOString() };
  if (!order.release_after || new Date(order.release_after) > now) {
    fields.release_after = now.toISOString();
  }

  const { data, error } = await createAdminClient()
    .from("orders")
    .update(fields)
    .eq("id", order.id)
    .eq("status", "delivered")
    .is("buyer_confirmed_at", null)
    .is("released_at", null)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("confirmReceipt error:", error);
    return { error: "Something went wrong. Please try again." };
  }
  if (!data) return { error: "The order changed. Reload and try again." };

  await recordOrderEvent(
    order.id,
    order.status,
    order.status,
    { id: userId, role: "buyer" },
    "Buyer confirmed receipt. Payout released early.",
  );
  try {
    await notifyReceiptConfirmed(order.id);
  } catch (err) {
    console.error("notifyReceiptConfirmed failed:", order.id, err);
  }

  revalidateOrder(order.id);
  return { success: true };
}

const reportSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.enum(PROBLEM_REASONS),
  description: z
    .string()
    .trim()
    .min(PROBLEM_DESCRIPTION_MIN)
    .max(PROBLEM_DESCRIPTION_MAX),
  photoPaths: z.array(z.string().max(200)).max(PROBLEM_PHOTOS_MAX),
});

const PHOTO_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

export async function reportProblem(
  input: z.infer<typeof reportSchema>,
): Promise<ActionResult> {
  const userId = await currentUserId();
  if (!userId) return { error: "Unauthorized" };

  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request" };
  const { orderId, reason, description } = parsed.data;
  const photoPaths = [...new Set(parsed.data.photoPaths)];

  const order = await getOrderForUpdate(orderId);
  if (!order || order.buyer_id !== userId) return { error: "Order not found" };
  if (!canReportProblem(order)) {
    return { error: "The time to report a problem with this order has passed." };
  }

  const db = createAdminClient();
  if (photoPaths.length > 0) {
    const names = photoPaths.map((path) => path.slice(orderId.length + 1));
    if (
      photoPaths.some((path) => !path.startsWith(`${orderId}/`)) ||
      names.some((name) => !PHOTO_NAME.test(name))
    ) {
      return { error: "Invalid photos" };
    }
    const { data: stored } = await db.storage
      .from(PROBLEM_PHOTOS_BUCKET)
      .list(orderId, { limit: 100 });
    const storedNames = new Set((stored ?? []).map((file) => file.name));
    if (names.some((name) => !storedNames.has(name))) {
      return { error: "Some photos didn't upload. Please try again." };
    }
  }

  const { data: report, error: insertError } = await db
    .from("order_problem_reports")
    .insert({
      order_id: order.id,
      buyer_id: order.buyer_id,
      seller_id: order.seller_id,
      reason,
      description,
      photo_paths: photoPaths,
    })
    .select("id")
    .single();
  if (insertError || !report) {
    if (insertError?.code === "23505") {
      return { error: "You already reported a problem with this order." };
    }
    console.error("reportProblem insert error:", insertError);
    return { error: "Something went wrong. Please try again." };
  }

  const result = await transitionOrder(
    order,
    "disputed",
    { id: userId, role: "buyer" },
    { note: `Problem reported: ${reason}` },
  );
  if (!result.ok) {
    await db.from("order_problem_reports").delete().eq("id", report.id);
    return { error: result.error };
  }

  try {
    await notifyOpsProblemReport(order.id, "reported");
  } catch (err) {
    console.error("notifyOpsProblemReport failed:", order.id, err);
  }

  revalidateOrder(order.id);
  return { success: true };
}

const responseSchema = z.object({
  orderId: z.string().uuid(),
  response: z.string().trim().min(1).max(SELLER_RESPONSE_MAX),
});

export async function respondToProblemReport(
  input: z.infer<typeof responseSchema>,
): Promise<ActionResult> {
  const userId = await currentUserId();
  if (!userId) return { error: "Unauthorized" };

  const parsed = responseSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request" };

  const order = await getOrderForUpdate(parsed.data.orderId);
  if (!order || order.seller_id !== userId) return { error: "Order not found" };

  const { data, error } = await createAdminClient()
    .from("order_problem_reports")
    .update({
      seller_response: parsed.data.response,
      seller_responded_at: new Date().toISOString(),
    })
    .eq("order_id", order.id)
    .eq("seller_id", userId)
    .eq("status", "open")
    .is("seller_response", null)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("respondToProblemReport error:", error);
    return { error: "Something went wrong. Please try again." };
  }
  if (!data) return { error: "This report can no longer be answered." };

  await recordOrderEvent(
    order.id,
    order.status,
    order.status,
    { id: userId, role: "seller" },
    "Seller responded to the problem report",
  );
  try {
    await notifyOpsProblemReport(order.id, "seller_responded");
  } catch (err) {
    console.error("notifyOpsProblemReport failed:", order.id, err);
  }

  revalidateOrder(order.id);
  return { success: true };
}

const resolveSchema = z.object({
  orderId: z.string().uuid(),
  outcome: z.enum(["release", "refund"]),
  note: z.string().trim().max(1000).optional(),
  relist: z.boolean().optional(),
});

export async function opsResolveProblemReport(
  input: z.infer<typeof resolveSchema>,
): Promise<ActionResult> {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };

  const parsed = resolveSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request" };
  const { orderId, outcome, relist } = parsed.data;
  const note = parsed.data.note || undefined;

  const order = await getOrderForUpdate(orderId);
  if (!order) return { error: "Order not found" };
  if (order.status !== "disputed") return { error: "This order is not disputed." };

  const actor = { id: adminId, role: "admin" as const };
  try {
    const result =
      outcome === "release"
        ? await releaseOrderPayout(order, actor)
        : await refundOrder(order, actor, {
            relistAs: relist ? "active" : null,
            finalStatus: "refunded",
            note: note ?? "Refunded after reviewing the problem report",
          });
    if (!result.ok) return { error: result.error };
  } catch (err) {
    console.error("opsResolveProblemReport error:", err);
    return {
      error: err instanceof Error ? err.message : "Stripe request failed",
    };
  }

  const { error } = await createAdminClient()
    .from("order_problem_reports")
    .update({ resolution_note: note ?? null, resolved_by: adminId })
    .eq("order_id", order.id)
    .eq("status", "resolved");
  if (error) console.error("opsResolveProblemReport note error:", error);
  if (note && outcome === "release") {
    await recordOrderEvent(order.id, "completed", "completed", actor, note);
  }

  revalidateOrder(order.id);
  return { success: true };
}
