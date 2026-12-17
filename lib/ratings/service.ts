import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Order } from "@/lib/db/types";
import { isRatingOpen, type RatingError } from "./rules";

export async function orderCompletedAt(
  order: Pick<Order, "id" | "status" | "released_at">,
): Promise<string | null> {
  if (order.status !== "completed") return null;
  if (order.released_at) return order.released_at;
  const { data } = await createAdminClient()
    .from("order_events")
    .select("created_at")
    .eq("order_id", order.id)
    .eq("to_status", "completed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.created_at as string | undefined) ?? null;
}

export async function submitOrderRating(input: {
  orderId: string;
  userId: string;
  stars: number;
  comment: string | null;
}): Promise<{ ok: true } | { ok: false; error: RatingError }> {
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select("id, buyer_id, seller_id, status, released_at")
    .eq("id", input.orderId)
    .maybeSingle();
  const order = data as Pick<Order, "id" | "buyer_id" | "seller_id" | "status" | "released_at"> | null;
  if (!order) return { ok: false, error: "not_found" };

  const role =
    order.buyer_id === input.userId
      ? "buyer"
      : order.seller_id === input.userId
        ? "seller"
        : null;
  if (!role) return { ok: false, error: "not_found" };
  if (order.status !== "completed") return { ok: false, error: "not_completed" };

  const completedAt = await orderCompletedAt(order);
  if (!isRatingOpen(completedAt)) return { ok: false, error: "window_closed" };

  const { data: existing } = await db
    .from("order_ratings")
    .select("id")
    .eq("order_id", order.id)
    .eq("rater_id", input.userId)
    .maybeSingle();
  if (existing) return { ok: false, error: "already_rated" };

  const { error } = await db.from("order_ratings").insert({
    order_id: order.id,
    rater_id: input.userId,
    ratee_id: role === "buyer" ? order.seller_id : order.buyer_id,
    rater_role: role,
    stars: input.stars,
    comment: input.comment,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "already_rated" };
    console.error("submitOrderRating error:", error);
    return { ok: false, error: "failed" };
  }
  return { ok: true };
}
