import { createClient, createDbClient } from "@/lib/supabase/server";
import type {
  ListingPickup,
  Order,
  OrderEvent,
  OrderWithDetails,
} from "./types";

const ORDER_DETAILS =
  "*, listing:listing_id(id, title, images:listing_images(url, order)), buyer:buyer_id(id, full_name), seller:seller_id(id, full_name)";

async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export async function getMyOrders(
  role: "buyer" | "seller",
): Promise<OrderWithDetails[]> {
  const userId = await currentUserId();
  if (!userId) return [];

  const db = await createDbClient();
  const { data, error } = await db
    .from("orders")
    .select(ORDER_DETAILS)
    .eq(role === "buyer" ? "buyer_id" : "seller_id", userId)
    .neq("status", "awaiting_payment")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("getMyOrders error:", error);
    return [];
  }
  return (data || []) as unknown as OrderWithDetails[];
}

export async function getMyOrder(
  orderId: string,
): Promise<{
  order: OrderWithDetails;
  role: "buyer" | "seller";
  events: OrderEvent[];
  pickup: ListingPickup | null;
} | null> {
  const userId = await currentUserId();
  if (!userId) return null;

  const db = await createDbClient();
  const { data } = await db
    .from("orders")
    .select(ORDER_DETAILS)
    .eq("id", orderId)
    .maybeSingle();
  const order = data as unknown as OrderWithDetails | null;
  if (!order) return null;

  const role =
    order.buyer_id === userId
      ? "buyer"
      : order.seller_id === userId
        ? "seller"
        : null;
  if (!role) return null;

  const [{ data: events }, pickupResult] = await Promise.all([
    db
      .from("order_events")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at"),
    role === "seller"
      ? db
          .from("listing_pickups")
          .select("*")
          .eq("listing_id", order.listing_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    order,
    role,
    events: (events || []) as OrderEvent[],
    pickup: (pickupResult.data as ListingPickup | null) ?? null,
  };
}

export async function getOpenOrderForListing(
  listingId: string,
): Promise<Pick<Order, "id" | "status"> | null> {
  const userId = await currentUserId();
  if (!userId) return null;

  const db = await createDbClient();
  const { data } = await db
    .from("orders")
    .select("id, status")
    .eq("listing_id", listingId)
    .not("status", "in", "(payment_failed,cancelled,refunded)")
    .maybeSingle();
  return data ?? null;
}
