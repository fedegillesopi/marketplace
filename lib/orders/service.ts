import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { notifyOrderEvent } from "@/lib/email/order-emails";
import { getStripe, orderReference, platformMetadata } from "@/lib/stripe";
import {
  NEW_SELLER_PAYOUT_HOLD_HOURS,
  NEW_SELLER_SALES_THRESHOLD,
  PAYOUT_HOLD_HOURS,
  toMinorUnits,
} from "@/lib/marketplace";
import {
  isRefundable,
  isReleasable,
  type OrderActorRole,
  type OrderStatus,
} from "./status";
import type { Order } from "@/lib/db/types";

type Actor = { id: string | null; role: OrderActorRole };

type Result = { ok: true } | { ok: false; error: string };

export async function getOrderForUpdate(
  orderId: string,
): Promise<Order | null> {
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();
  return (data as Order | null) ?? null;
}

export async function recordOrderEvent(
  orderId: string,
  from: OrderStatus | null,
  to: OrderStatus,
  actor: Actor,
  note?: string,
) {
  const db = createAdminClient();
  const { error } = await db.from("order_events").insert({
    order_id: orderId,
    from_status: from,
    to_status: to,
    actor_id: actor.id,
    actor_role: actor.role,
    note: note || null,
  });
  if (error) console.error("recordOrderEvent error:", error);

  if (from !== to) {
    try {
      await notifyOrderEvent(orderId, to);
    } catch (err) {
      console.error("notifyOrderEvent failed:", orderId, to, err);
    }
  }
}

export async function transitionOrder(
  order: Order,
  to: OrderStatus,
  actor: Actor,
  options: { note?: string; fields?: Record<string, unknown> } = {},
): Promise<Result> {
  const db = createAdminClient();
  const fields: Record<string, unknown> = { ...options.fields, status: to };

  if (to === "delivered") {
    const deliveredAt = new Date();
    fields.delivered_at = deliveredAt.toISOString();
    fields.release_after = new Date(
      deliveredAt.getTime() +
        (await payoutHoldHours(order.seller_id)) * 3600_000,
    ).toISOString();
  }

  const { data, error } = await db
    .from("orders")
    .update(fields)
    .eq("id", order.id)
    .eq("status", order.status)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  if (!data)
    return { ok: false, error: "The order changed. Reload and try again." };

  await recordOrderEvent(order.id, order.status, to, actor, options.note);
  return { ok: true };
}

async function payoutHoldHours(sellerId: string): Promise<number> {
  const db = createAdminClient();
  const { count } = await db
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("seller_id", sellerId)
    .eq("status", "completed");

  return (count ?? 0) < NEW_SELLER_SALES_THRESHOLD
    ? NEW_SELLER_PAYOUT_HOLD_HOURS
    : PAYOUT_HOLD_HOURS;
}

export async function releaseOrderPayout(
  order: Order,
  actor: Actor,
): Promise<Result> {
  if (!isReleasable(order.status)) {
    return {
      ok: false,
      error: "Only delivered or disputed orders can be released.",
    };
  }
  if (!order.stripe_charge_id) {
    return { ok: false, error: "The order has no captured charge." };
  }

  const db = createAdminClient();
  const { data: seller } = await db
    .from("profiles")
    .select("stripe_account_id")
    .eq("id", order.seller_id)
    .single();

  if (!seller?.stripe_account_id) {
    return {
      ok: false,
      error: "The seller has not connected a payout account yet.",
    };
  }

  const stripe = getStripe();
  const account = await stripe.accounts.retrieve(seller.stripe_account_id);
  if (account.capabilities?.transfers !== "active") {
    return {
      ok: false,
      error: "The seller's payout account is not ready for transfers.",
    };
  }

  const transfer = await stripe.transfers.create(
    {
      amount: toMinorUnits(Number(order.seller_amount)),
      currency: "aed",
      destination: seller.stripe_account_id,
      source_transaction: order.stripe_charge_id,
      transfer_group: order.id,
      description: `UAE Resell payout ${orderReference(order.id)}`,
      metadata: platformMetadata({
        order_id: order.id,
        order_reference: orderReference(order.id),
        seller_id: order.seller_id,
      }),
    },
    { idempotencyKey: `release-${order.id}` },
  );

  return transitionOrder(order, "completed", actor, {
    note: "Payout released",
    fields: {
      stripe_transfer_id: transfer.id,
      released_at: new Date().toISOString(),
    },
  });
}

export async function refundOrder(
  order: Order,
  actor: Actor,
  options: {
    relistAs: "active" | "draft" | null;
    finalStatus: "refunded" | "cancelled";
    note?: string;
  },
): Promise<Result> {
  if (!isRefundable(order.status)) {
    return { ok: false, error: "This order can no longer be refunded." };
  }
  if (!order.stripe_payment_intent_id) {
    return { ok: false, error: "The order has no payment to refund." };
  }

  const refund = await getStripe().refunds.create(
    {
      payment_intent: order.stripe_payment_intent_id,
      metadata: platformMetadata({
        order_id: order.id,
        order_reference: orderReference(order.id),
      }),
    },
    { idempotencyKey: `refund-${order.id}` },
  );

  const fields: Record<string, unknown> = { stripe_refund_id: refund.id };
  if (options.finalStatus === "cancelled")
    fields.cancelled_at = new Date().toISOString();

  const result = await transitionOrder(order, options.finalStatus, actor, {
    note: options.note,
    fields,
  });
  if (!result.ok) return result;

  if (order.courier_provider === "quiqup") {
    const { cancelQuiqupShipment } = await import("@/lib/couriers/quiqup");
    await cancelQuiqupShipment(order.id);
  }

  if (options.relistAs) {
    const db = createAdminClient();
    await db
      .from("listings")
      .update({ status: options.relistAs })
      .eq("id", order.listing_id)
      .eq("status", "sold");
  }

  return { ok: true };
}
