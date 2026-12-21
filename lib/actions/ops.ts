"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { getAdminUserId } from "@/lib/auth/admin";
import {
  getOrderForUpdate,
  recordOrderEvent,
  refundOrder,
  releaseOrderPayout,
  transitionOrder,
} from "@/lib/orders/service";
import { manualTransitionsFrom, ORDER_STATUSES } from "@/lib/orders/status";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasActiveJob } from "@/lib/drivers/job-sync";
import { calculateFees } from "@/lib/marketplace";
import type { OrderDelivery } from "@/lib/db/types";
import { notifyDeliveryQuote } from "@/lib/email/order-emails";

const transitionSchema = z.object({
  orderId: z.string().uuid(),
  to: z.enum(ORDER_STATUSES),
  note: z.string().max(1000).optional(),
});

function revalidateOrder(orderId: string) {
  revalidatePath(`/ops/orders/${orderId}`);
  revalidatePath("/ops");
  revalidatePath(`/dashboard/orders/${orderId}`);
}

export async function opsTransitionOrder(
  input: z.infer<typeof transitionSchema>,
) {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };

  const parsed = transitionSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request" };

  const order = await getOrderForUpdate(parsed.data.orderId);
  if (!order) return { error: "Order not found" };

  if (!manualTransitionsFrom(order.status).includes(parsed.data.to)) {
    return {
      error: `Cannot move an order from ${order.status} to ${parsed.data.to}`,
    };
  }

  const result = await transitionOrder(
    order,
    parsed.data.to,
    { id: adminId, role: "admin" },
    {
      note: parsed.data.note,
    },
  );
  if (!result.ok) return { error: result.error };

  revalidateOrder(order.id);
  return { success: true };
}

export async function opsReleasePayout(orderId: string) {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };

  const order = await getOrderForUpdate(orderId);
  if (!order) return { error: "Order not found" };

  try {
    const result = await releaseOrderPayout(order, {
      id: adminId,
      role: "admin",
    });
    if (!result.ok) return { error: result.error };
  } catch (err) {
    console.error("opsReleasePayout error:", err);
    return {
      error: err instanceof Error ? err.message : "Stripe transfer failed",
    };
  }

  revalidateOrder(order.id);
  return { success: true };
}

const refundSchema = z.object({
  orderId: z.string().uuid(),
  relist: z.boolean(),
  note: z.string().max(1000).optional(),
});

export async function opsRefundOrder(input: z.infer<typeof refundSchema>) {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };

  const parsed = refundSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request" };

  const order = await getOrderForUpdate(parsed.data.orderId);
  if (!order) return { error: "Order not found" };

  try {
    const result = await refundOrder(
      order,
      { id: adminId, role: "admin" },
      {
        relistAs: parsed.data.relist ? "active" : null,
        finalStatus: "refunded",
        note: parsed.data.note,
      },
    );
    if (!result.ok) return { error: result.error };
  } catch (err) {
    console.error("opsRefundOrder error:", err);
    return {
      error: err instanceof Error ? err.message : "Stripe refund failed",
    };
  }

  revalidateOrder(order.id);
  return { success: true };
}

const noteSchema = z.object({
  orderId: z.string().uuid(),
  note: z.string().min(1).max(1000),
});

export async function opsAddNote(input: z.infer<typeof noteSchema>) {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };

  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request" };

  const order = await getOrderForUpdate(parsed.data.orderId);
  if (!order) return { error: "Order not found" };

  await recordOrderEvent(
    order.id,
    order.status,
    order.status,
    { id: adminId, role: "admin" },
    parsed.data.note,
  );
  revalidateOrder(order.id);
  return { success: true };
}

async function loadDelivery(orderId: string) {
  const db = createAdminClient();
  const { data } = await db
    .from("order_deliveries")
    .select("*")
    .eq("order_id", orderId)
    .maybeSingle();
  return data as OrderDelivery | null;
}

const quoteSchema = z.object({
  orderId: z.string().uuid(),
  fee: z.number().min(0).max(10_000),
});

export async function opsSetDeliveryQuote(input: z.infer<typeof quoteSchema>) {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };

  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request" };

  const order = await getOrderForUpdate(parsed.data.orderId);
  const delivery = await loadDelivery(parsed.data.orderId);
  if (!order || !delivery) return { error: "Order not found" };
  if (order.status !== "awaiting_payment" || delivery.method !== "courier") {
    return { error: "This order does not need a delivery quote" };
  }

  const fees = calculateFees(
    Number(order.item_price),
    Number(order.fee_rate),
    parsed.data.fee,
  );
  const db = createAdminClient();
  const { data: updated } = await db
    .from("orders")
    .update({
      delivery_fee: fees.deliveryFee,
      total: fees.total,
      stripe_checkout_session_id: null,
    })
    .eq("id", order.id)
    .eq("status", "awaiting_payment")
    .is("stripe_checkout_session_id", null)
    .select("id")
    .maybeSingle();
  if (!updated) return { error: "The buyer is paying now. Reload and try again." };

  await db
    .from("order_deliveries")
    .update({ quote_status: "quoted" })
    .eq("order_id", order.id);
  await recordOrderEvent(
    order.id,
    order.status,
    order.status,
    { id: adminId, role: "admin" },
    `Delivery quoted at AED ${fees.deliveryFee}`,
  );
  try {
    await notifyDeliveryQuote(order.id);
  } catch (err) {
    console.error("notifyDeliveryQuote failed:", err);
  }

  revalidateOrder(order.id);
  return { success: true };
}

const scheduleSchema = z.object({
  orderId: z.string().uuid(),
  pickupAt: z.iso.datetime({ offset: true }),
  reference: z.string().trim().max(200).optional(),
});

export async function opsScheduleCourierPickup(
  input: z.infer<typeof scheduleSchema>,
) {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };

  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request" };

  const order = await getOrderForUpdate(parsed.data.orderId);
  const delivery = await loadDelivery(parsed.data.orderId);
  if (!order || !delivery) return { error: "Order not found" };
  if (delivery.method !== "courier") {
    return { error: "This order is picked up in person" };
  }
  if (!["paid", "awaiting_pickup", "delivery_failed"].includes(order.status)) {
    return { error: "The courier pickup can no longer be scheduled" };
  }
  if (await hasActiveJob(order.id)) {
    return { error: "This order is on the driver job board. Withdraw the job first." };
  }

  const db = createAdminClient();
  const pickupAt = new Date(parsed.data.pickupAt).toISOString();
  await db
    .from("order_deliveries")
    .update({ courier_reference: parsed.data.reference || null })
    .eq("order_id", order.id);

  const actor = { id: adminId, role: "admin" as const };
  const note = `Courier pickup scheduled for ${pickupAt}`;
  if (order.status === "awaiting_pickup") {
    await db.from("orders").update({ courier_pickup_at: pickupAt, courier_provider: "manual" }).eq("id", order.id);
    await recordOrderEvent(order.id, order.status, order.status, actor, note);
  } else {
    const result = await transitionOrder(order, "awaiting_pickup", actor, {
      note,
      fields: { courier_pickup_at: pickupAt, courier_provider: "manual" },
    });
    if (!result.ok) return { error: result.error };
  }

  revalidateOrder(order.id);
  return { success: true };
}

const proofSchema = z.object({
  orderId: z.string().uuid(),
  path: z.string().max(300),
});

export async function opsSetProofPhoto(input: z.infer<typeof proofSchema>) {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };

  const parsed = proofSchema.safeParse(input);
  if (!parsed.success || !parsed.data.path.startsWith(`${parsed.data.orderId}/`)) {
    return { error: "Invalid request" };
  }

  const db = createAdminClient();
  const { data } = await db
    .from("order_deliveries")
    .update({ proof_photo_path: parsed.data.path })
    .eq("order_id", parsed.data.orderId)
    .select("order_id")
    .maybeSingle();
  if (!data) return { error: "Order not found" };

  revalidateOrder(parsed.data.orderId);
  return { success: true };
}

const deliveredSchema = z.object({
  orderId: z.string().uuid(),
  code: z.string().trim().optional(),
  note: z.string().max(1000).optional(),
});

export async function opsMarkDelivered(input: z.infer<typeof deliveredSchema>) {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };

  const parsed = deliveredSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request" };

  const order = await getOrderForUpdate(parsed.data.orderId);
  const delivery = await loadDelivery(parsed.data.orderId);
  if (!order || !delivery) return { error: "Order not found" };
  if (order.status !== "out_for_delivery") {
    return { error: "Only orders out for delivery can be marked delivered" };
  }

  const codeOk = parsed.data.code === delivery.handover_code;
  const photoOk = delivery.leave_at_door && Boolean(delivery.proof_photo_path);
  if (!codeOk && !photoOk) {
    return {
      error: delivery.leave_at_door
        ? "Upload the delivery photo or enter the buyer's code"
        : "Enter the buyer's code",
    };
  }

  const result = await transitionOrder(
    order,
    "delivered",
    { id: adminId, role: "admin" },
    {
      note:
        parsed.data.note ||
        (codeOk ? "Delivered with the buyer's code" : "Left at the door with a photo"),
    },
  );
  if (!result.ok) return { error: result.error };

  revalidateOrder(order.id);
  return { success: true };
}

export async function opsBookQuiqup(orderId: string) {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };
  if (!z.string().uuid().safeParse(orderId).success) return { error: "Invalid request" };

  const { bookQuiqupShipment } = await import("@/lib/couriers/quiqup");
  const result = await bookQuiqupShipment(orderId, { id: adminId, role: "admin" });
  if (!result.ok) return { error: result.error };

  revalidateOrder(orderId);
  return { success: true };
}
