import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { getJobBlocker } from "@/lib/drivers/jobs";
import { DRIVER_ACTIVE_JOB_STATUSES, type DeliveryJob, type JobBlocker } from "@/lib/drivers/job-rules";
import type { ItemSize, OrderDelivery } from "@/lib/db/types";
import type { OrderStatus } from "@/lib/orders/status";

const JOB_DETAILS =
  "*, order:order_id(id, status, buyer_id, seller_id, listing_id, delivery_area, listing:listing_id(title, location, item_size, weight_band, images:listing_images(url, order)))";

type JobRow = DeliveryJob & {
  order: {
    id: string;
    status: OrderStatus;
    buyer_id: string;
    seller_id: string;
    listing_id: string;
    delivery_area: string | null;
    listing: {
      title: string;
      location: string | null;
      item_size: ItemSize;
      weight_band: string;
      images: { url: string; order: number }[] | null;
    } | null;
  } | null;
};

export type JobSummary = {
  id: string;
  orderId: string;
  status: DeliveryJob["status"];
  pay: number;
  title: string;
  imageUrl: string | null;
  itemSize: ItemSize | null;
  weightBand: string | null;
  pickupLocation: string | null;
  deliveryArea: string | null;
  leaveAtDoor: boolean;
  note: string | null;
  publishedAt: string;
  closedAt: string | null;
  inMyAreas: boolean;
};

export type JobDetail = JobSummary & {
  orderStatus: OrderStatus;
  acceptedAt: string | null;
  failureReason: DeliveryJob["failure_reason"];
  pickup: {
    address: string | null;
    window: string | null;
    name: string | null;
    phone: string | null;
  } | null;
  dropoff: {
    address: string | null;
    instructions: string | null;
    name: string | null;
    phone: string | null;
  } | null;
};

function toSummary(row: JobRow, areas: string[], leaveAtDoor: boolean): JobSummary {
  const listing = row.order?.listing ?? null;
  const area = row.order?.delivery_area ?? null;
  return {
    id: row.id,
    orderId: row.order_id,
    status: row.status,
    pay: Number(row.driver_pay),
    title: listing?.title ?? "—",
    imageUrl: [...(listing?.images ?? [])].sort((a, b) => a.order - b.order)[0]?.url ?? null,
    itemSize: listing?.item_size ?? null,
    weightBand: listing?.weight_band ?? null,
    pickupLocation: listing?.location ?? null,
    deliveryArea: area,
    leaveAtDoor,
    note: row.ops_note,
    publishedAt: row.published_at,
    closedAt: row.closed_at,
    inMyAreas: Boolean(area && areas.includes(area)),
  };
}

async function driverAreas(driverId: string): Promise<string[] | null> {
  const { data, error } = await createAdminClient()
    .from("drivers")
    .select("areas")
    .eq("user_id", driverId)
    .maybeSingle();
  if (error) throw error;
  return (data?.areas as string[] | undefined) ?? null;
}

async function doorOrders(orderIds: string[]): Promise<Set<string>> {
  if (orderIds.length === 0) return new Set();
  const { data, error } = await createAdminClient()
    .from("order_deliveries")
    .select("order_id")
    .in("order_id", orderIds)
    .eq("leave_at_door", true);
  if (error) throw error;
  return new Set((data ?? []).map((row) => row.order_id as string));
}

export async function getDriverBoard(driverId: string): Promise<{
  blocker: JobBlocker | null;
  open: JobSummary[];
  active: JobSummary[];
  past: JobSummary[];
} | null> {
  const areas = await driverAreas(driverId);
  if (!areas) return null;

  const db = createAdminClient();
  const blocker = await getJobBlocker(driverId);
  const [own, open] = await Promise.all([
    db
      .from("delivery_jobs")
      .select(JOB_DETAILS)
      .eq("driver_id", driverId)
      .order("published_at", { ascending: false })
      .limit(50),
    blocker
      ? null
      : db
          .from("delivery_jobs")
          .select(JOB_DETAILS)
          .eq("status", "open")
          .order("published_at", { ascending: true })
          .limit(100),
  ]);
  if (own.error) throw own.error;
  if (open?.error) throw open.error;

  const ownRows = (own.data ?? []) as unknown as JobRow[];
  const openRows = ((open?.data ?? []) as unknown as JobRow[]).filter(
    (row) => row.order && row.order.buyer_id !== driverId && row.order.seller_id !== driverId,
  );
  const door = await doorOrders([...ownRows, ...openRows].map((row) => row.order_id));
  const summarize = (row: JobRow) => toSummary(row, areas, door.has(row.order_id));
  const isActive = (row: JobRow) => DRIVER_ACTIVE_JOB_STATUSES.includes(row.status);

  return {
    blocker,
    open: openRows.map(summarize).sort((a, b) => Number(b.inMyAreas) - Number(a.inMyAreas)),
    active: ownRows.filter(isActive).map(summarize),
    past: ownRows.filter((row) => !isActive(row)).slice(0, 20).map(summarize),
  };
}

export async function getDriverJob(driverId: string, jobId: string): Promise<JobDetail | null> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("delivery_jobs")
    .select(JOB_DETAILS)
    .eq("id", jobId)
    .eq("driver_id", driverId)
    .maybeSingle();
  if (error) throw error;
  const row = data as unknown as JobRow | null;
  if (!row?.order) return null;

  const { data: deliveryRow, error: deliveryError } = await db
    .from("order_deliveries")
    .select("address, instructions, recipient_name, recipient_phone, leave_at_door")
    .eq("order_id", row.order_id)
    .maybeSingle();
  if (deliveryError) throw deliveryError;
  const delivery = deliveryRow as Pick<
    OrderDelivery,
    "address" | "instructions" | "recipient_name" | "recipient_phone" | "leave_at_door"
  > | null;

  let pickup: JobDetail["pickup"] = null;
  if (row.status === "accepted") {
    const [{ data: address }, { data: seller }] = await Promise.all([
      db
        .from("listing_pickups")
        .select("address, pickup_window")
        .eq("listing_id", row.order.listing_id)
        .maybeSingle(),
      db.from("profiles").select("full_name, phone").eq("id", row.order.seller_id).maybeSingle(),
    ]);
    pickup = {
      address: address?.address ?? null,
      window: address?.pickup_window ?? null,
      name: seller?.full_name ?? null,
      phone: seller?.phone ?? null,
    };
  }

  const showDropoff = row.status === "picked_up" || row.status === "out_for_delivery";
  return {
    ...toSummary(row, (await driverAreas(driverId)) ?? [], Boolean(delivery?.leave_at_door)),
    orderStatus: row.order.status,
    acceptedAt: row.accepted_at,
    failureReason: row.failure_reason,
    pickup,
    dropoff:
      showDropoff && delivery
        ? {
            address: delivery.address,
            instructions: delivery.instructions,
            name: delivery.recipient_name,
            phone: delivery.recipient_phone,
          }
        : null,
  };
}
