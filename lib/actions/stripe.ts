"use server";

import { getStripe } from "@/lib/stripe";
import { calculateFees, CHECKOUT_SESSION_MINUTES, toMinorUnits } from "@/lib/marketplace";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPathname } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";
import { revalidatePath } from "next/cache";

export async function createStripeAccount() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const db = await createDbClient();

  const { data: profile } = await db
    .from("profiles")
    .select("stripe_account_id")
    .eq("id", user.id)
    .single();

  if (profile?.stripe_account_id) {
    return { accountId: profile.stripe_account_id };
  }

  const account = await getStripe().accounts.create({
    type: "express",
    email: user.email || undefined,
    metadata: {
      user_id: user.id,
    },
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
    settings: {
      payouts: {
        schedule: {
          interval: "manual",
        },
      },
    },
  });

  const { error } = await db
    .from("profiles")
    .update({ stripe_account_id: account.id })
    .eq("id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/dashboard");
  return { accountId: account.id };
}

export async function createOnboardingLink(accountId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  const accountLink = await getStripe().accountLinks.create({
    account: accountId,
    refresh_url: `${origin}/dashboard/stripe`,
    return_url: `${origin}/dashboard/stripe/success`,
    type: "account_onboarding",
  });

  return { url: accountLink.url };
}

export async function getStripeStatus() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const db = await createDbClient();
  const { data: profile } = await db
    .from("profiles")
    .select("stripe_account_id")
    .eq("id", user.id)
    .single();

  if (!profile?.stripe_account_id) {
    return { connected: false };
  }

  const account = await getStripe().accounts.retrieve(profile.stripe_account_id);

  return {
    connected: true,
    accountId: account.id,
    chargesEnabled: account.charges_enabled,
    payoutsEnabled: account.payouts_enabled,
    detailsSubmitted: account.details_submitted,
  };
}

export async function createCheckoutSession(listingId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const db = await createDbClient();

  const { data: listing, error: listingError } = await db
    .from("listings")
    .select("id, user_id, title, price, images:listing_images(url, order)")
    .eq("id", listingId)
    .eq("status", "active")
    .single();

  if (listingError || !listing) {
    return { error: "Listing not found or not available" };
  }

  if (listing.user_id === user.id) {
    return { error: "Cannot buy your own listing" };
  }

  const admin = createAdminClient();
  const stripe = getStripe();
  const locale = await getLocale();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  const { data: openOrder } = await admin
    .from("orders")
    .select("id, buyer_id, status, stripe_checkout_session_id")
    .eq("listing_id", listingId)
    .not("status", "in", "(payment_failed,cancelled,refunded)")
    .maybeSingle();

  if (openOrder) {
    if (
      openOrder.buyer_id === user.id &&
      openOrder.status === "awaiting_payment" &&
      openOrder.stripe_checkout_session_id
    ) {
      const existing = await stripe.checkout.sessions.retrieve(
        openOrder.stripe_checkout_session_id,
      );
      if (existing.status === "open" && existing.url) return { url: existing.url };
    }
    return { error: "This product is already being purchased" };
  }

  const fees = calculateFees(Number(listing.price));

  const { data: order, error: orderError } = await admin
    .from("orders")
    .insert({
      listing_id: listing.id,
      buyer_id: user.id,
      seller_id: listing.user_id,
      item_price: fees.itemPrice,
      delivery_fee: 0,
      fee_rate: fees.rate,
      platform_fee: fees.platformFee,
      seller_amount: fees.sellerAmount,
      total: fees.itemPrice,
      currency: "AED",
      status: "awaiting_payment",
    })
    .select("id")
    .single();

  if (orderError || !order) {
    if (orderError?.code === "23505") {
      return { error: "This product is already being purchased" };
    }
    console.error("Order insert error:", orderError);
    return { error: "Could not start checkout" };
  }

  const images = (listing.images as { url: string; order: number }[] | null) ?? [];

  let session;
  try {
    session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        line_items: [
          {
            price_data: {
              currency: "aed",
              product_data: {
                name: listing.title,
                images: images
                  .sort((a, b) => a.order - b.order)
                  .slice(0, 1)
                  .map((img) => img.url),
              },
              unit_amount: toMinorUnits(fees.itemPrice),
            },
            quantity: 1,
          },
        ],
        payment_intent_data: {
          transfer_group: order.id,
          metadata: { order_id: order.id, listing_id: listing.id },
        },
        expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_SESSION_MINUTES * 60,
        success_url: `${origin}${getPathname({ href: `/dashboard/orders/${order.id}`, locale })}?purchase=success`,
        cancel_url: `${origin}${getPathname({ href: `/listings/${listing.id}`, locale })}`,
        metadata: { order_id: order.id, listing_id: listing.id },
      },
      { idempotencyKey: `checkout-${order.id}` },
    );
  } catch (err) {
    console.error("Checkout session error:", err);
    await admin.from("orders").update({ status: "payment_failed" }).eq("id", order.id);
    return { error: "Could not start checkout" };
  }

  await admin
    .from("orders")
    .update({ stripe_checkout_session_id: session.id })
    .eq("id", order.id);

  return { url: session.url };
}
