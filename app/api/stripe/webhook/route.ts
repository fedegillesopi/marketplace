import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import Stripe from "stripe";

let _supabaseAdmin: SupabaseClient | null = null;

function getSupabaseAdmin(): SupabaseClient {
  if (!_supabaseAdmin) {
    _supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );
  }
  return _supabaseAdmin;
}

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
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        await handleCheckoutCompleted(session);
        break;
      }

      case "payment_intent.payment_failed": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        await handlePaymentFailed(paymentIntent);
        break;
      }

      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        await handleChargeRefunded(charge);
        break;
      }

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

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const paymentIntentId = session.payment_intent as string;
  const db = getSupabaseAdmin();

  const { data: transaction } = await db
    .from("transactions")
    .select("id, listing_id")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .single();

  if (!transaction) {
    console.error("No transaction found for payment_intent:", paymentIntentId);
    return;
  }

  await db
    .from("transactions")
    .update({ status: "succeeded" })
    .eq("id", transaction.id);

  await db
    .from("listings")
    .update({ status: "sold" })
    .eq("id", transaction.listing_id);
}

async function handlePaymentFailed(paymentIntent: Stripe.PaymentIntent) {
  const db = getSupabaseAdmin();
  await db
    .from("transactions")
    .update({ status: "failed" })
    .eq("stripe_payment_intent_id", paymentIntent.id);
}

async function handleChargeRefunded(charge: Stripe.Charge) {
  const paymentIntentId = charge.payment_intent as string;
  const db = getSupabaseAdmin();

  await db
    .from("transactions")
    .update({ status: "refunded" })
    .eq("stripe_payment_intent_id", paymentIntentId);
}
