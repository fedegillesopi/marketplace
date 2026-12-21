import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { getAdminUserId } from "@/lib/auth/admin";
import { ACTIVE_JOB_STATUSES, type DeliveryJob } from "@/lib/drivers/job-rules";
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

const OPS_JOB = "*, driver:driver_id(user_id, full_name, phone, vehicle_type, vehicle_plate)";

export type OpsJob = DeliveryJob & {
  driver: {
    user_id: string;
    full_name: string;
    phone: string;
    vehicle_type: string;
    vehicle_plate: string;
  } | null;
};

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
  if (!(await getAdminUserId())) return [];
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
  job: OpsJob | null;
  pickupPhotoUrl: string | null;
} | null> {
  if (!(await getAdminUserId())) return null;
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select(ORDER_DETAILS)
    .eq("id", orderId)
    .maybeSingle();
  const order = data as unknown as OpsOrder | null;
  if (!order) return null;

  const [{ data: events }, { data: pickup }, { data: delivery }, { data: jobRow }] =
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
      db
        .from("delivery_jobs")
        .select(OPS_JOB)
        .eq("order_id", orderId)
        .order("published_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
  const job = (jobRow as unknown as OpsJob | null) ?? null;
  const typedDelivery = (delivery as OrderDelivery | null) ?? null;

  return {
    order,
    events: (events || []) as OrderEvent[],
    pickup: (pickup as ListingPickup | null) ?? null,
    delivery: typedDelivery,
    proofPhotoUrl: typedDelivery?.proof_photo_path
      ? await signedProofUrl(typedDelivery.proof_photo_path)
      : null,
    job,
    pickupPhotoUrl: job?.pickup_photo_path ? await signedProofUrl(job.pickup_photo_path) : null,
  };
}

export async function listPendingQuotes(): Promise<OpsOrder[]> {
  if (!(await getAdminUserId())) return [];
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

export type DeliveryLane = "needs_courier" | "scheduled" | "in_transit" | "problems" | "delivered";

export type OpsDelivery = OpsOrder & {
  delivery: OrderDelivery | null;
  job: OpsJob | null;
  lane: DeliveryLane;
  late: boolean;
};

const LATE_ASSIGN_HOURS = 12;

function laneFor(order: OpsOrder, delivery: OrderDelivery | null, job: OpsJob | null): DeliveryLane {
  if (order.status === "delivered" || order.status === "completed") return "delivered";
  if (
    order.status === "delivery_failed" ||
    order.status === "disputed" ||
    ["collection_failed", "on_hold", "delivery_failed"].includes(delivery?.courier_state ?? "")
  ) {
    return "problems";
  }
  if (order.status === "picked_up" || order.status === "out_for_delivery") return "in_transit";
  if (order.status === "awaiting_pickup") {
    const waiting = job ? job.status === "open" : order.courier_provider !== "quiqup" && !order.courier_pickup_at;
    return waiting ? "needs_courier" : "scheduled";
  }
  return "needs_courier";
}

export async function listDeliveriesForOps(): Promise<OpsDelivery[]> {
  if (!(await getAdminUserId())) return [];
  const db = createAdminClient();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();

  const [{ data: open, error }, { data: recent }] = await Promise.all([
    db
      .from("orders")
      .select(ORDER_DETAILS)
      .eq("delivery_method", "courier")
      .in("status", ["paid", "awaiting_pickup", "picked_up", "out_for_delivery", "delivery_failed", "disputed"])
      .order("paid_at", { ascending: true })
      .limit(300),
    db
      .from("orders")
      .select(ORDER_DETAILS)
      .eq("delivery_method", "courier")
      .in("status", ["delivered", "completed"])
      .gte("delivered_at", since)
      .order("delivered_at", { ascending: false })
      .limit(50),
  ]);
  if (error) {
    console.error("listDeliveriesForOps error:", error);
    return [];
  }

  const orders = [...((open || []) as unknown as OpsOrder[]), ...((recent || []) as unknown as OpsOrder[])];
  if (orders.length === 0) return [];

  const orderIds = orders.map((order) => order.id);
  const [{ data: deliveries }, { data: jobs }] = await Promise.all([
    db.from("order_deliveries").select("*").in("order_id", orderIds),
    db.from("delivery_jobs").select(OPS_JOB).in("order_id", orderIds).in("status", ACTIVE_JOB_STATUSES),
  ]);
  const jobByOrder = new Map(((jobs || []) as unknown as OpsJob[]).map((job) => [job.order_id, job]));
  const byOrder = new Map(
    ((deliveries || []) as OrderDelivery[]).map((delivery) => [delivery.order_id, delivery]),
  );

  const now = Date.now();
  return orders.map((order) => {
    const delivery = byOrder.get(order.id) ?? null;
    const job = jobByOrder.get(order.id) ?? null;
    const lane = laneFor(order, delivery, job);
    const late =
      (lane === "needs_courier" &&
        Boolean(order.paid_at) &&
        now - new Date(order.paid_at as string).getTime() > LATE_ASSIGN_HOURS * 3_600_000) ||
      (lane === "scheduled" &&
        Boolean(order.courier_pickup_at) &&
        new Date(order.courier_pickup_at as string).getTime() < now);
    return { ...order, delivery, job, lane, late };
  });
}
