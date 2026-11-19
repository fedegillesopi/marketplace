import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { OrderStatus } from "@/lib/orders/status";
import type { ListingPickup, OrderEvent, OrderWithDetails } from "./types";

const ORDER_DETAILS =
  "*, listing:listing_id(id, title, location, item_size, weight_band, images:listing_images(url, order)), buyer:buyer_id(id, full_name, phone), seller:seller_id(id, full_name, phone, stripe_account_id)";

export type OpsOrder = OrderWithDetails & {
  listing:
    | (OrderWithDetails["listing"] & {
        location: string | null;
        item_size: string;
        weight_band: string;
      })
    | null;
  buyer: { id: string; full_name: string | null; phone: string | null } | null;
  seller: {
    id: string;
    full_name: string | null;
    phone: string | null;
    stripe_account_id: string | null;
  } | null;
};

export async function listOrdersForOps(
  status?: OrderStatus,
): Promise<OpsOrder[]> {
  const db = createAdminClient();
  let query = db
    .from("orders")
    .select(ORDER_DETAILS)
    .order("created_at", { ascending: false })
    .limit(200);
  query = status
    ? query.eq("status", status)
    : query.neq("status", "awaiting_payment");

  const { data, error } = await query;
  if (error) {
    console.error("listOrdersForOps error:", error);
    return [];
  }
  return (data || []) as unknown as OpsOrder[];
}

export async function getOrderForOps(
  orderId: string,
): Promise<{
  order: OpsOrder;
  events: OrderEvent[];
  pickup: ListingPickup | null;
} | null> {
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select(ORDER_DETAILS)
    .eq("id", orderId)
    .maybeSingle();
  const order = data as unknown as OpsOrder | null;
  if (!order) return null;

  const [{ data: events }, { data: pickup }] = await Promise.all([
    db
      .from("order_events")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at"),
    db
      .from("listing_pickups")
      .select("*")
      .eq("listing_id", order.listing_id)
      .maybeSingle(),
  ]);

  return {
    order,
    events: (events || []) as OrderEvent[],
    pickup: (pickup as ListingPickup | null) ?? null,
  };
}
