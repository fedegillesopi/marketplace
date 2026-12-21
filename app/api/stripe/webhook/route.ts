import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getStripe, orderReference, platformMetadata } from "@/lib/stripe";
import { toMinorUnits } from "@/lib/marketplace";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordOrderEvent } from "@/lib/orders/service";
import { syncDeliveryJob } from "@/lib/drivers/job-sync";
import type { Order } from "@/lib/db/types";
import type { OrderStatus } from "@/lib/orders/status";

const SYSTEM = { id: null, role: "system" as const };

export async function POST(request: Request) {
  const body = await request.text();
  const sig = request.headers.get("stripe-signature");

  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;

  try {
    event = getStripe().webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await handleCheckoutPaid(event.data.object as Stripe.Checkout.Session);
        break;

      case "checkout.session.expired":
      case "checkout.session.async_payment_failed":
        await handleCheckoutFailed(
          event.data.object as Stripe.Checkout.Session,
        );
        break;

      case "charge.refunded":
        await handleChargeRefunded(event.data.object as Stripe.Charge);
        break;

      case "charge.dispute.created":
        await handleDisputeCreated(event.data.object as Stripe.Dispute);
        break;

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error(`Error processing webhook ${event.type}:`, error);
    return NextResponse.json(
      { error: "Webhook handler failed" },
      { status: 500 },
    );
  }
}

async function findOrderForSession(
  session: Stripe.Checkout.Session,
): Promise<Order | null> {
  const db = createAdminClient();
  const orderId = session.metadata?.order_id;

  const query = db.from("orders").select("*");
  const { data } = orderId
    ? await query.eq("id", orderId).maybeSingle()
    : await query.eq("stripe_checkout_session_id", session.id).maybeSingle();

  return (data as Order | null) ?? null;
}

async function findOrderByPaymentIntent(
  paymentIntentId: string,
): Promise<Order | null> {
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select("*")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .maybeSingle();
  return (data as Order | null) ?? null;
}

async function setStatus(
  order: Order,
  to: OrderStatus,
  fields: Record<string, unknown> = {},
  note?: string,
): Promise<boolean> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("orders")
    .update({ ...fields, status: to })
    .eq("id", order.id)
    .eq("status", order.status)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!data) return false;

  await syncDeliveryJob(order.id, to);
  await recordOrderEvent(order.id, order.status, to, SYSTEM, note);
  return true;
}

async function refundUnmatchedPayment(
  order: Order,
  paymentIntentId: string,
  reason: string,
) {
  await getStripe().refunds.create(
    {
      payment_intent: paymentIntentId,
      metadata: platformMetadata({
        order_id: order.id,
        order_reference: orderReference(order.id),
        reason,
      }),
    },
    { idempotencyKey: `unmatched-refund-${paymentIntentId}` },
  );
  await recordOrderEvent(
    order.id,
    order.status,
    order.status,
    SYSTEM,
    `Payment ${paymentIntentId} refunded automatically: ${reason}`,
  );
}

async function handleCheckoutPaid(session: Stripe.Checkout.Session) {
  if (session.payment_status !== "paid") return;

  const order = await findOrderForSession(session);
  if (!order) {
    console.error("No order found for checkout session:", session.id);
    return;
  }

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? null);

  if (order.status !== "awaiting_payment") {
    if (paymentIntentId && order.stripe_payment_intent_id !== paymentIntentId) {
      await refundUnmatchedPayment(
        order,
        paymentIntentId,
        `order was already ${order.status}`,
      );
    }
    return;
  }

  if (!paymentIntentId) {
    console.error("Paid checkout without payment intent:", session.id);
    return;
  }

  if (
    order.stripe_checkout_session_id &&
    order.stripe_checkout_session_id !== session.id
  ) {
    await refundUnmatchedPayment(order, paymentIntentId, "superseded checkout");
    return;
  }

  if (session.amount_total !== toMinorUnits(Number(order.total))) {
    await refundUnmatchedPayment(
      order,
      paymentIntentId,
      `amount ${session.amount_total} does not match order total ${order.total}`,
    );
    return;
  }

  const paymentIntent =
    await getStripe().paymentIntents.retrieve(paymentIntentId);
  const chargeId =
    typeof paymentIntent.latest_charge === "string"
      ? paymentIntent.latest_charge
      : (paymentIntent.latest_charge?.id ?? null);

  const updated = await setStatus(order, "paid", {
    stripe_checkout_session_id: session.id,
    stripe_payment_intent_id: paymentIntentId,
    stripe_charge_id: chargeId,
    paid_at: new Date().toISOString(),
  });
  if (!updated) {
    const current = await findOrderForSession(session);
    if (current && current.stripe_payment_intent_id !== paymentIntentId) {
      await refundUnmatchedPayment(
        current,
        paymentIntentId,
        `order changed to ${current.status} while paying`,
      );
    }
    return;
  }

  const db = createAdminClient();
  const { error } = await db
    .from("listings")
    .update({ status: "sold" })
    .eq("id", order.listing_id);
  if (error) throw error;

  await db
    .from("auctions")
    .update({ status: "cancelled" })
    .eq("listing_id", order.listing_id)
    .eq("status", "live");
}

async function handleCheckoutFailed(session: Stripe.Checkout.Session) {
  const order = await findOrderForSession(session);
  if (!order || order.status !== "awaiting_payment") return;

  if (order.payment_due_at) {
    const db = createAdminClient();
    await db
      .from("orders")
      .update({ stripe_checkout_session_id: null })
      .eq("id", order.id)
      .eq("stripe_checkout_session_id", session.id);
    return;
  }

  await setStatus(order, "payment_failed");
}

async function handleChargeRefunded(charge: Stripe.Charge) {
  if (!charge.refunded) return;
  const paymentIntentId =
    typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : charge.payment_intent?.id;
  if (!paymentIntentId) return;

  const order = await findOrderByPaymentIntent(paymentIntentId);
  if (!order || ["refunded", "cancelled"].includes(order.status)) return;
  if (order.status === "completed" || order.released_at) {
    await recordOrderEvent(
      order.id,
      order.status,
      order.status,
      SYSTEM,
      "Refunded in Stripe after the seller was paid. The seller transfer was not reversed.",
    );
    return;
  }
  await setStatus(order, "refunded", {}, "Refunded in Stripe");
}

async function handleDisputeCreated(dispute: Stripe.Dispute) {
  const paymentIntentId =
    typeof dispute.payment_intent === "string"
      ? dispute.payment_intent
      : dispute.payment_intent?.id;
  if (!paymentIntentId) return;

  const order = await findOrderByPaymentIntent(paymentIntentId);
  if (!order || ["refunded", "cancelled", "disputed"].includes(order.status))
    return;
  if (order.status === "completed" || order.released_at) {
    await recordOrderEvent(
      order.id,
      order.status,
      order.status,
      SYSTEM,
      `Card dispute ${dispute.id} opened after the seller was paid. Handle it in Stripe.`,
    );
    return;
  }
  await setStatus(order, "disputed", {}, "Card dispute opened in Stripe");
}
