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
