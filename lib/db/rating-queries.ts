import { createClient } from "@/lib/supabase/server";
import type { OrderRating, PublicRating, RatingSummary } from "./types";

export async function getOrderRatings(orderId: string): Promise<OrderRating[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("order_ratings")
    .select("*")
    .eq("order_id", orderId);
  if (error) {
    console.error("getOrderRatings error:", error);
    return [];
  }
  return (data || []) as OrderRating[];
}

export async function getUserRatingSummary(userId: string): Promise<RatingSummary> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("user_rating_summary", { p_user_id: userId });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return { average: null, count: 0 };
  return {
    average: row.average_stars === null ? null : Number(row.average_stars),
    count: Number(row.rating_count ?? 0),
  };
}

export async function getRecentRatings(userId: string, limit = 5): Promise<PublicRating[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("order_ratings")
    .select("*, rater:rater_id(full_name)")
    .eq("ratee_id", userId)
    .not("comment", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    console.error("getRecentRatings error:", error);
    return [];
  }
  return (data || []) as unknown as PublicRating[];
}

export async function getSellerName(userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle();
  return (data?.full_name as string | null | undefined) ?? null;
}
