"use server";

import { getStripe, PLATFORM_FEE_PERCENT } from "@/lib/stripe";
import { createClient, createDbClient } from "@/lib/supabase/server";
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
    .select("*, images:listing_images(url, order)")
    .eq("id", listingId)
    .eq("status", "active")
    .single();

  if (listingError || !listing) {
    return { error: "Listing not found or not available" };
  }

  if (listing.user_id === user.id) {
    return { error: "Cannot buy your own listing" };
  }

  const { data: sellerProfile } = await db
    .from("profiles")
    .select("stripe_account_id")
    .eq("id", listing.user_id)
    .single();

  if (!sellerProfile?.stripe_account_id) {
    return { error: "Seller has not connected their payment account" };
  }

  const { data: existingTransaction } = await db
    .from("transactions")
    .select("id")
    .eq("listing_id", listingId)
    .eq("status", "pending")
    .single();

  if (existingTransaction) {
    return { error: "This listing already has a pending transaction" };
  }

  const amountInCents = Math.round(listing.price * 100);
  const platformFeeInCents = Math.round(amountInCents * (PLATFORM_FEE_PERCENT / 100));

  const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "aed",
          product_data: {
            name: listing.title,
            images: listing.images
              ?.sort((a: { order: number }, b: { order: number }) => a.order - b.order)
              .slice(0, 1)
              .map((img: { url: string }) => img.url) || [],
          },
          unit_amount: amountInCents,
        },
        quantity: 1,
      },
    ],
    payment_intent_data: {
      application_fee_amount: platformFeeInCents,
      transfer_data: {
        destination: sellerProfile.stripe_account_id,
      },
      metadata: {
        listing_id: listingId,
        buyer_id: user.id,
        seller_id: listing.user_id,
      },
    },
    success_url: `${origin}/dashboard/transactions?success=true`,
    cancel_url: `${origin}/listings/${listingId}`,
    metadata: {
      listing_id: listingId,
      buyer_id: user.id,
      seller_id: listing.user_id,
    },
  });

  const { error: transactionError } = await db.from("transactions").insert({
    listing_id: listingId,
    buyer_id: user.id,
    seller_id: listing.user_id,
    amount: listing.price,
    platform_fee: listing.price * (PLATFORM_FEE_PERCENT / 100),
    seller_amount: listing.price * (1 - PLATFORM_FEE_PERCENT / 100),
    currency: "AED",
    stripe_payment_intent_id: session.payment_intent as string,
    status: "pending",
  });

  if (transactionError) {
    console.error("Transaction insert error:", transactionError);
  }

  return { url: session.url };
}
