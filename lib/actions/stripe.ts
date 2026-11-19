"use server";

import { getStripe } from "@/lib/stripe";
import { createCheckoutForOrder, createPendingOrder } from "@/lib/orders/create";
import type { Order } from "@/lib/db/types";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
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
    .select("id, user_id, price, sale_format, auctions(status, bid_count)")
    .eq("id", listingId)
    .eq("status", "active")
    .single();

  if (listingError || !listing) {
    return { error: "Listing not found or not available" };
  }

  if (listing.user_id === user.id) {
    return { error: "Cannot buy your own listing" };
  }

  const liveAuction = (
    (listing.auctions as { status: string; bid_count: number }[] | null) ?? []
  ).find((auction) => auction.status === "live");

  if (listing.sale_format === "auction" || (liveAuction && liveAuction.bid_count > 0)) {
    return { error: "This product can only be bought through the auction" };
  }

  const locale = await getLocale();
  const admin = createAdminClient();

  const { data: openOrder } = await admin
    .from("orders")
    .select("*")
    .eq("listing_id", listingId)
    .not("status", "in", "(payment_failed,cancelled,refunded)")
    .maybeSingle();

  if (openOrder) {
    if (openOrder.buyer_id === user.id && openOrder.status === "awaiting_payment") {
      return createCheckoutForOrder(openOrder as Order, locale);
    }
    return { error: "This product is already being purchased" };
  }

  const created = await createPendingOrder({
    listingId: listing.id,
    buyerId: user.id,
    sellerId: listing.user_id,
    price: Number(listing.price),
    source: "buy_now",
    actor: { id: user.id, role: "buyer" },
  });

  if ("error" in created) return { error: created.error };

  const checkout = await createCheckoutForOrder(created.order, locale);
  if ("error" in checkout) {
    await admin
      .from("orders")
      .update({ status: "payment_failed" })
      .eq("id", created.order.id)
      .eq("status", "awaiting_payment");
  }
  return checkout;
}

export async function payOrder(orderId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const admin = createAdminClient();
  const { data: order } = await admin.from("orders").select("*").eq("id", orderId).maybeSingle();

  if (!order || order.buyer_id !== user.id) return { error: "Order not found" };
  if (order.status !== "awaiting_payment") return { error: "This order is not awaiting payment" };
  if (order.payment_due_at && new Date(order.payment_due_at) < new Date()) {
    return { error: "The payment deadline has passed" };
  }

  return createCheckoutForOrder(order as Order, await getLocale());
}
