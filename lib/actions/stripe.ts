"use server";

import { getStripe, platformMetadata } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";

export async function createStripeAccount() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const db = createAdminClient();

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
    metadata: platformMetadata({ user_id: user.id }),
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
    settings: {
      payouts: {
        schedule: {
          interval: "daily",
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

export async function getStripeStatus() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const db = createAdminClient();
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

/**
 * Client secret for Stripe's embedded Connect components, so a seller enters
 * their ID and bank details on our own payouts page instead of being sent to
 * a Stripe-hosted page. The connected account is still created and verified
 * by Stripe; nothing sensitive passes through UAE Resell.
 */
export async function createPayoutSession(): Promise<{ clientSecret: string } | { error: string }> {
  const created = await createStripeAccount();
  if ("error" in created) return { error: created.error ?? "Could not create a payout account" };

  try {
    const session = await getStripe().accountSessions.create({
      account: created.accountId,
      components: {
        account_onboarding: {
          enabled: true,
          features: { external_account_collection: true },
        },
        account_management: {
          enabled: true,
          features: { external_account_collection: true },
        },
        notification_banner: {
          enabled: true,
          features: { external_account_collection: true },
        },
      },
    });
    return { clientSecret: session.client_secret };
  } catch (err) {
    console.error("Account session failed:", err);
    return { error: "Payout setup is unavailable right now. Please try again." };
  }
}
