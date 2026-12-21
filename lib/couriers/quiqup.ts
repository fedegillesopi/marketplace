import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { orderReference } from "@/lib/stripe";
import { transitionOrder } from "@/lib/orders/service";
import type { OrderStatus } from "@/lib/orders/status";
import { hasActiveJob } from "@/lib/drivers/job-sync";
import type { Order, OrderDelivery } from "@/lib/db/types";

const SYSTEM = { id: null, role: "system" as const };

const SIZE_NOTE: Record<string, string> = {
  small: "Small item (fits in a car boot)",
  medium: "Medium item",
  large: "Large item (needs a van)",
};

const WEIGHT_NOTE: Record<string, string> = {
  under_5kg: "under 5 kg",
  "5_to_20kg": "5 to 20 kg",
  "20_to_50kg": "20 to 50 kg",
  over_50kg: "over 50 kg",
};

const STAGING_API_URL = "https://api.staging.quiqup.com";

function isProduction(): boolean {
  return process.env.VERCEL_ENV === "production" || (!process.env.VERCEL_ENV && process.env.NODE_ENV === "production");
}

function apiUrl(): string | null {
  const explicit = process.env.QUIQUP_API_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  return isProduction() ? null : STAGING_API_URL;
}

function config() {
  return {
    baseUrl: apiUrl(),
    apiKey: process.env.QUIQUP_API_KEY,
    kind: process.env.QUIQUP_SERVICE_KIND || "partner_next_day",
  };
}

export function quiqupConfigured(): boolean {
  return Boolean(process.env.QUIQUP_API_KEY && apiUrl());
}

const REBOOKABLE_STATES = ["delivery_failed", "collection_failed", "cancelled"];

export function quiqupIsHandling(delivery: { courier_order_id: string | null; courier_state: string | null }): boolean {
  return Boolean(delivery.courier_order_id) && !REBOOKABLE_STATES.includes(delivery.courier_state ?? "");
}

export function quiqupCanRebook(status: OrderStatus, courierState: string | null): boolean {
  return status === "delivery_failed" && courierState !== null && REBOOKABLE_STATES.includes(courierState);
}

async function quiqupFetch(path: string, init: RequestInit) {
  const { baseUrl, apiKey } = config();
  if (!apiKey) throw new Error("Quiqup is not configured (QUIQUP_API_KEY)");
  if (!baseUrl) throw new Error("Quiqup is not configured (QUIQUP_API_URL is required in production)");
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...init.headers,
    },
  });
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!response.ok) {
    throw new Error(`Quiqup ${response.status}: ${typeof body === "string" ? body : JSON.stringify(body)}`.slice(0, 500));
  }
  return body as Record<string, unknown>;
}

function pickOrder(body: Record<string, unknown>): Record<string, unknown> {
  const nested = body.order ?? body.data;
  return (nested && typeof nested === "object" ? nested : body) as Record<string, unknown>;
}

export async function bookQuiqupShipment(
  orderId: string,
  actor: { id: string | null; role: "admin" | "system" },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = createAdminClient();
  const [{ data: orderRow }, { data: deliveryRow }] = await Promise.all([
    db.from("orders").select("*, listing:listing_id(title, item_size, weight_band)").eq("id", orderId).maybeSingle(),
    db.from("order_deliveries").select("*").eq("order_id", orderId).maybeSingle(),
  ]);
  const order = orderRow as (Order & { listing: { title: string; item_size: string; weight_band: string } | null }) | null;
  const delivery = deliveryRow as OrderDelivery | null;

  if (!order || !delivery) return { ok: false, error: "Order not found" };
  if (delivery.method !== "courier") return { ok: false, error: "This order is picked up in person" };
  if (!quiqupConfigured()) {
    return { ok: false, error: "Quiqup is not configured (set QUIQUP_API_KEY and QUIQUP_API_URL)" };
  }
  const previousId = delivery.courier_order_id;
  const rebooking = Boolean(previousId);
  if (rebooking && !quiqupCanRebook(order.status, delivery.courier_state)) {
    return { ok: false, error: "This order is already booked with a courier" };
  }
  if (!["paid", "awaiting_pickup", "delivery_failed"].includes(order.status)) {
    return { ok: false, error: "Only paid orders can be booked with Quiqup" };
  }
  if (order.status === "awaiting_pickup" && order.courier_pickup_at) {
    return { ok: false, error: "A courier pickup is already scheduled for this order" };
  }
  if (order.stripe_refund_id) {
    return { ok: false, error: "This order is being refunded" };
  }

  const [{ data: pickup }, { data: seller }] = await Promise.all([
    db.from("listing_pickups").select("address, pickup_window").eq("listing_id", order.listing_id).maybeSingle(),
    db.from("profiles").select("full_name, phone").eq("id", order.seller_id).maybeSingle(),
  ]);
  if (!pickup?.address) return { ok: false, error: "The seller has no pickup address" };
  if (!seller?.phone) return { ok: false, error: "The seller has no phone number on their profile" };
  if (!delivery.address || !delivery.recipient_phone) {
    return { ok: false, error: "The buyer's delivery details are incomplete" };
  }

  const title = order.listing?.title ?? "UAE Resell item";
  const itemNote = [
    order.listing ? SIZE_NOTE[order.listing.item_size] : null,
    order.listing ? WEIGHT_NOTE[order.listing.weight_band] : null,
  ]
    .filter(Boolean)
    .join(", ");

  const destinationNotes = [
    delivery.instructions,
    delivery.leave_at_door ? "Buyer allows leave at door: take a photo as proof." : "Hand over in person.",
  ]
    .filter(Boolean)
    .join(" ");

  const ref = orderReference(order.id);
  const bookingUuid = rebooking ? randomUUID() : order.id;
  const bookedAt = new Date().toISOString();

  let claim = db
    .from("order_deliveries")
    .update({ courier_order_id: bookingUuid, courier_state: "booking", courier_state_at: bookedAt })
    .eq("order_id", order.id);
  claim = previousId
    ? claim.eq("courier_order_id", previousId).in("courier_state", REBOOKABLE_STATES)
    : claim.is("courier_order_id", null);
  const { data: claimed } = await claim.select("order_id").maybeSingle();
  if (!claimed) return { ok: false, error: "This order is already booked with a courier" };

  const releaseClaim = () =>
    db
      .from("order_deliveries")
      .update({
        courier_order_id: previousId,
        courier_state: delivery.courier_state,
        courier_state_at: delivery.courier_state_at,
      })
      .eq("order_id", order.id)
      .eq("courier_order_id", bookingUuid);

  if (await hasActiveJob(order.id)) {
    await releaseClaim();
    return { ok: false, error: "This order is on the driver job board. Withdraw the job first." };
  }

  let created: Record<string, unknown>;
  try {
    const body = await quiqupFetch("/orders", {
      method: "POST",
      body: JSON.stringify({
        uuid: bookingUuid,
        kind: config().kind,
        partner_order_id: ref,
        ready_for_collection: true,
        payment_mode: "pre_paid",
        notes: `UAE Resell ${ref}. ${itemNote}`.trim(),
        origin: {
          contact_name: seller.full_name || "UAE Resell seller",
          contact_phone: seller.phone,
          address: { address1: pickup.address, town: "Dubai", country: "AE" },
          notes: [pickup.pickup_window ? `Pickup window: ${pickup.pickup_window}` : null, `Order ${ref}`]
            .filter(Boolean)
            .join(". "),
        },
        destination: {
          contact_name: delivery.recipient_name || "UAE Resell buyer",
          contact_phone: delivery.recipient_phone,
          address: {
            address1: delivery.address,
            address2: delivery.area ?? undefined,
            town: "Dubai",
            country: "AE",
          },
          notes: destinationNotes,
        },
        items: [{ name: title.slice(0, 200), quantity: 1 }],
      }),
    });
    created = pickOrder(body);
  } catch (err) {
    console.error("bookQuiqupShipment error:", err);
    await releaseClaim();
    return { ok: false, error: err instanceof Error ? err.message : "Quiqup booking failed" };
  }

  const quiqupId = String(created.id ?? created.uuid ?? bookingUuid);
  const state = typeof created.state === "string" ? created.state : "ready_for_collection";
  const trackingUrl = typeof created.tracking_url === "string" ? created.tracking_url : null;

  await db
    .from("order_deliveries")
    .update({ courier_order_id: quiqupId, courier_state: state, courier_state_at: bookedAt })
    .eq("order_id", order.id)
    .eq("courier_order_id", bookingUuid);

  const result = await transitionOrder(order, "awaiting_pickup", actor, {
    note: `Booked with Quiqup (${quiqupId})`,
    fields: { courier_provider: "quiqup", courier_tracking_url: trackingUrl },
  });
  if (!result.ok) return result;
  return { ok: true };
}

export async function cancelQuiqupShipment(orderId: string): Promise<void> {
  const db = createAdminClient();
  const { data } = await db
    .from("order_deliveries")
    .select("courier_order_id")
    .eq("order_id", orderId)
    .maybeSingle();
  const quiqupId = data?.courier_order_id as string | undefined;
  if (!quiqupId || !quiqupConfigured()) return;
  try {
    await quiqupFetch("/orders/batch/set_cancelled", {
      method: "PUT",
      body: JSON.stringify({ order_ids: [quiqupId] }),
    });
    await db.from("order_deliveries").update({ courier_state: "cancelled" }).eq("order_id", orderId);
  } catch (err) {
    console.error("cancelQuiqupShipment error (cancel it in Quiqdash):", orderId, err);
  }
}

export function verifyQuiqupSignature(rawBody: string, timestamp: string | null, signature: string | null): boolean {
  const secret = process.env.QUIQUP_WEBHOOK_SECRET;
  if (!secret || !timestamp || !signature) return false;
  const sentAt = Number(timestamp) > 1e12 ? Number(timestamp) : Number(timestamp) * 1000;
  if (!Number.isFinite(sentAt) || Math.abs(Date.now() - sentAt) > 5 * 60_000) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

const STATE_TO_STATUS: Record<string, OrderStatus> = {
  collected: "picked_up",
  at_depot: "picked_up",
  scheduled: "picked_up",
  in_transit: "picked_up",
  out_for_delivery: "out_for_delivery",
  delivery_complete: "delivered",
  delivery_failed: "delivery_failed",
  collection_failed: "delivery_failed",
};

const PROGRESS: OrderStatus[] = ["paid", "awaiting_pickup", "picked_up", "out_for_delivery", "delivered"];

export async function applyQuiqupEvent(payload: {
  id?: unknown;
  uuid?: unknown;
  state?: unknown;
  state_updated_at?: unknown;
  tracking_url?: unknown;
  delivery_failure_reason?: unknown;
}): Promise<string> {
  const quiqupId = String(payload.id ?? "");
  const state = typeof payload.state === "string" ? payload.state : null;
  if (!quiqupId || !state) return "ignored: missing id or state";

  const db = createAdminClient();
  let { data: delivery } = await db
    .from("order_deliveries")
    .select("order_id, courier_state_at")
    .eq("courier_order_id", quiqupId)
    .maybeSingle();
  if (!delivery && typeof payload.uuid === "string") {
    ({ data: delivery } = await db
      .from("order_deliveries")
      .select("order_id, courier_state_at")
      .eq("courier_order_id", payload.uuid)
      .maybeSingle());
  }
  if (!delivery) return "ignored: unknown or replaced shipment";

  const stateAt = typeof payload.state_updated_at === "string" ? payload.state_updated_at : new Date().toISOString();
  if (delivery.courier_state_at && new Date(delivery.courier_state_at) >= new Date(stateAt)) {
    return "ignored: stale event";
  }

  await db
    .from("order_deliveries")
    .update({ courier_state: state, courier_state_at: stateAt })
    .eq("order_id", delivery.order_id);
  if (typeof payload.tracking_url === "string") {
    await db.from("orders").update({ courier_tracking_url: payload.tracking_url }).eq("id", delivery.order_id);
  }

  const target = STATE_TO_STATUS[state];
  if (!target) return `recorded: ${state}`;

  const { data: orderRow } = await db.from("orders").select("*").eq("id", delivery.order_id).maybeSingle();
  const order = orderRow as Order | null;
  if (!order) return "ignored: order missing";

  const from = PROGRESS.indexOf(order.status === "delivery_failed" ? "awaiting_pickup" : order.status);
  const to = PROGRESS.indexOf(target);
  const forward = target === "delivery_failed" ? ["awaiting_pickup", "picked_up", "out_for_delivery"].includes(order.status) : from >= 0 && to > from;
  if (!forward) return `recorded: ${state} (order is ${order.status})`;

  const reason = typeof payload.delivery_failure_reason === "string" ? `: ${payload.delivery_failure_reason}` : "";
  const result = await transitionOrder(order, target, SYSTEM, { note: `Quiqup: ${state}${reason}`.slice(0, 1000) });
  return result.ok ? `moved to ${target}` : `not moved: ${result.error}`;
}
