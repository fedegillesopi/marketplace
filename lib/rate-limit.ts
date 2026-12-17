import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

const rateMap = new Map<string, { count: number; resetAt: number }>();

function checkMemoryRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateMap.get(key);

  if (!entry || now > entry.resetAt) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (entry.count >= maxRequests) {
    return false;
  }

  entry.count++;
  return true;
}

export async function checkRateLimit(
  key: string,
  maxRequests: number = 10,
  windowMs: number = 60000,
): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("check_rate_limit", {
      p_key: key,
      p_max: maxRequests,
      p_window_seconds: Math.max(1, Math.ceil(windowMs / 1000)),
    });
    if (error || typeof data !== "boolean") throw error ?? new Error("Unexpected rate limit response");
    return data;
  } catch (err) {
    console.error("checkRateLimit fallback to memory:", err);
    return checkMemoryRateLimit(key, maxRequests, windowMs);
  }
}
