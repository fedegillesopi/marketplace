import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  STRIKE_RESTRICTION_THRESHOLD,
  STRIKE_WINDOW_DAYS,
} from "@/lib/marketplace";

export const ACCOUNT_RESTRICTED = "account_restricted";

export async function isRestrictedBuyer(userId: string): Promise<boolean> {
  const since = new Date(Date.now() - STRIKE_WINDOW_DAYS * 86_400_000);
  const { count, error } = await createAdminClient()
    .from("user_strikes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gt("created_at", since.toISOString());
  if (error) {
    console.error("isRestrictedBuyer error:", error);
    return false;
  }
  return (count ?? 0) >= STRIKE_RESTRICTION_THRESHOLD;
}

export function restrictedError() {
  return {
    error:
      "Your account can't buy right now because of unpaid orders. Contact support.",
    code: ACCOUNT_RESTRICTED,
  };
}
