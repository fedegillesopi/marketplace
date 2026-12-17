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

export async function createOnboardingLink() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const { data: profile } = await createAdminClient()
    .from("profiles")
    .select("stripe_account_id")
    .eq("id", user.id)
    .single();

  const accountId = profile?.stripe_account_id as string | null | undefined;
  if (!accountId) return { error: "Connect a payout account first" };

  const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  try {
    await getStripe().accounts.update(accountId, {
      metadata: platformMetadata({ user_id: user.id }),
      settings: { payouts: { schedule: { interval: "daily" } } },
    });
  } catch (err) {
    console.error("Payout schedule update failed:", err);
  }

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
