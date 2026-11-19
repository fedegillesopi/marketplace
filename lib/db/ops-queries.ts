import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { OrderStatus } from "@/lib/orders/status";
import type {
  ListingPickup,
  OrderDelivery,
  OrderEvent,
  OrderWithDetails,
} from "./types";
import { signedProofUrl } from "./order-queries";

const ORDER_DETAILS =
  "*, listing:listing_id(id, title, location, item_size, weight_band, allows_local_pickup, images:listing_images(url, order)), buyer:buyer_id(id, full_name, phone), seller:seller_id(id, full_name, phone, stripe_account_id)";

export type OpsOrder = OrderWithDetails & {
  listing:
    | (OrderWithDetails["listing"] & {
        location: string | null;
        item_size: string;
        weight_band: string;
        allows_local_pickup: boolean;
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
  delivery: OrderDelivery | null;
  proofPhotoUrl: string | null;
} | null> {
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select(ORDER_DETAILS)
    .eq("id", orderId)
    .maybeSingle();
  const order = data as unknown as OpsOrder | null;
  if (!order) return null;

  const [{ data: events }, { data: pickup }, { data: delivery }] =
    await Promise.all([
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
      db
        .from("order_deliveries")
        .select("*")
        .eq("order_id", orderId)
        .maybeSingle(),
    ]);
  const typedDelivery = (delivery as OrderDelivery | null) ?? null;

  return {
    order,
    events: (events || []) as OrderEvent[],
    pickup: (pickup as ListingPickup | null) ?? null,
    delivery: typedDelivery,
    proofPhotoUrl: typedDelivery?.proof_photo_path
      ? await signedProofUrl(typedDelivery.proof_photo_path)
      : null,
  };
}

export async function listPendingQuotes(): Promise<OpsOrder[]> {
  const db = createAdminClient();
  const { data: rows } = await db
    .from("order_deliveries")
    .select("order_id")
    .eq("quote_status", "pending");
  const ids = (rows ?? []).map((row) => row.order_id as string);
  if (ids.length === 0) return [];

  const { data, error } = await db
    .from("orders")
    .select(ORDER_DETAILS)
    .in("id", ids)
    .eq("status", "awaiting_payment")
    .order("created_at");
  if (error) {
    console.error("listPendingQuotes error:", error);
    return [];
  }
  return (data || []) as unknown as OpsOrder[];
}
