import "server-only";

import { createClient, createDbClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  ListingPickup,
  Order,
  OrderDelivery,
  OrderEvent,
  OrderWithDetails,
} from "./types";

const ORDER_DETAILS =
  "*, listing:listing_id(id, title, images:listing_images(url, order)), buyer:buyer_id(id, full_name), seller:seller_id(id, full_name)";

const BUYER_PICKUP_STATUSES: Order["status"][] = [
  "paid",
  "awaiting_pickup",
  "delivered",
  "disputed",
];

export async function signedProofUrl(path: string): Promise<string | null> {
  const { data } = await createAdminClient()
    .storage.from("delivery-proofs")
    .createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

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
  delivery: OrderDelivery | null;
  proofPhotoUrl: string | null;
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

  const [{ data: events }, deliveryResult] = await Promise.all([
    db
      .from("order_events")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at"),
    role === "buyer"
      ? db
          .from("order_deliveries")
          .select("*")
          .eq("order_id", orderId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const delivery = (deliveryResult.data as OrderDelivery | null) ?? null;

  const buyerSeesPickup =
    role === "buyer" &&
    order.delivery_method === "local_pickup" &&
    BUYER_PICKUP_STATUSES.includes(order.status);

  let pickup: ListingPickup | null = null;
  if (role === "seller") {
    const { data } = await db
      .from("listing_pickups")
      .select("*")
      .eq("listing_id", order.listing_id)
      .maybeSingle();
    pickup = (data as ListingPickup | null) ?? null;
  } else if (buyerSeesPickup) {
    const { data } = await createAdminClient()
      .from("listing_pickups")
      .select("*")
      .eq("listing_id", order.listing_id)
      .maybeSingle();
    pickup = (data as ListingPickup | null) ?? null;
  }

  return {
    order,
    role,
    events: (events || []) as OrderEvent[],
    pickup,
    delivery,
    proofPhotoUrl: delivery?.proof_photo_path
      ? await signedProofUrl(delivery.proof_photo_path)
      : null,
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
