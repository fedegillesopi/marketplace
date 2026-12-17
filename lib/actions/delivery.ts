"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  CHECKOUT_SESSION_MINUTES,
  DUBAI_AREAS,
  HANDOVER_CODE_MAX_ATTEMPTS,
  PAYMENT_DEADLINE_MAX_HOURS,
  QUOTE_RESPONSE_HOURS,
  calculateFees,
  canLeaveAtDoor,
  quoteDelivery,
} from "@/lib/marketplace";
import {
  createCheckoutForOrder,
  createPendingOrder,
  expireOpenCheckout,
} from "@/lib/orders/create";
import { transitionOrder } from "@/lib/orders/service";
import { isRestrictedBuyer, restrictedError } from "@/lib/auctions/strikes";
import type { ItemSize, Order, OrderDelivery } from "@/lib/db/types";

async function currentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

function newHandoverCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export async function startBuyNow(listingId: string) {
  const user = await currentUser();
  if (!user) return { error: "Unauthorized" };
  if (await isRestrictedBuyer(user.id)) return restrictedError();

  if (!(await checkRateLimit(`buy:${user.id}`, 10, 60000))) {
    return { error: "Too many requests. Please try again later." };
  }

  const admin = createAdminClient();
  const { data: listing } = await admin
    .from("listings")
    .select("id, user_id, price, status, sale_format, auctions(status, bid_count)")
    .eq("id", listingId)
    .maybeSingle();

  if (!listing || listing.status !== "active") {
    return { error: "Listing not found or not available" };
  }
  if (listing.user_id === user.id) return { error: "Cannot buy your own listing" };

  const liveAuction = (
    (listing.auctions as { status: string; bid_count: number }[] | null) ?? []
  ).find((auction) => auction.status === "live");
  if (listing.sale_format === "auction" || (liveAuction && liveAuction.bid_count > 0)) {
    return { error: "This product can only be bought through the auction" };
  }

  const { data: openOrder } = await admin
    .from("orders")
    .select("id, buyer_id, status")
    .eq("listing_id", listingId)
    .not("status", "in", "(payment_failed,cancelled,refunded)")
    .maybeSingle();

  if (openOrder) {
    if (openOrder.buyer_id === user.id && openOrder.status === "awaiting_payment") {
      return { orderId: openOrder.id as string };
    }
    return { error: "This product is already being purchased" };
  }

  const created = await createPendingOrder({
    listingId: listing.id,
    buyerId: user.id,
    sellerId: listing.user_id,
    price: Number(listing.price),
    source: "buy_now",
    paymentDueAt: new Date(Date.now() + CHECKOUT_SESSION_MINUTES * 60_000),
    actor: { id: user.id, role: "buyer" },
  });
  if ("error" in created) return { error: created.error };

  return { orderId: created.order.id };
}

const deliverySchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("local_pickup") }),
  z.object({
    method: z.literal("courier"),
    area: z.enum(DUBAI_AREAS),
    address: z.string().trim().min(5).max(300),
    instructions: z.string().trim().max(300).optional(),
    recipientName: z.string().trim().min(2).max(100),
    recipientPhone: z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{7,20}$/),
    leaveAtDoor: z.boolean(),
  }),
]);

export type DeliveryInput = z.infer<typeof deliverySchema>;

export async function saveDeliveryAndPay(orderId: string, input: DeliveryInput) {
  const user = await currentUser();
  if (!user) return { error: "Unauthorized" };

  if (!(await checkRateLimit(`delivery:${user.id}`, 20, 60000))) {
    return { error: "Too many requests. Please try again later." };
  }

  const parsed = deliverySchema.safeParse(input);
  if (!parsed.success) return { error: "Check the delivery details" };
  const values = parsed.data;

  const admin = createAdminClient();
  const { data } = await admin.from("orders").select("*").eq("id", orderId).maybeSingle();
  const order = data as Order | null;

  if (!order || order.buyer_id !== user.id) return { error: "Order not found" };
  if (order.status !== "awaiting_payment") {
    return { error: "This order is not awaiting payment" };
  }
  if (order.payment_due_at && new Date(order.payment_due_at) < new Date()) {
    return { error: "The payment deadline has passed" };
  }

  const [{ data: listing }, { data: existingRow }] = await Promise.all([
    admin
      .from("listings")
      .select("item_size, weight_band, allows_local_pickup")
      .eq("id", order.listing_id)
      .single(),
    admin.from("order_deliveries").select("*").eq("order_id", order.id).maybeSingle(),
  ]);
  if (!listing) return { error: "Order not found" };
  const existing = existingRow as OrderDelivery | null;

  if (values.method === "local_pickup" && !listing.allows_local_pickup) {
    return { error: "The seller does not offer in-person pickup" };
  }
  if (
    values.method === "courier" &&
    values.leaveAtDoor &&
    !canLeaveAtDoor(Number(order.item_price))
  ) {
    return { error: "Leave at door is not available for this product" };
  }

  const quote = quoteDelivery({
    method: values.method,
    area: values.method === "courier" ? values.area : null,
    itemSize: listing.item_size as ItemSize,
    weightBand: listing.weight_band,
  });

  const area = values.method === "courier" ? values.area : null;
  const keepQuoted =
    quote.kind === "manual" &&
    existing?.quote_status === "quoted" &&
    existing.method === values.method &&
    existing.area === area &&
    existing.address === (values.method === "courier" ? values.address : null);

  const quoteStatus =
    quote.kind === "manual" ? (keepQuoted ? "quoted" : "pending") : "auto";
  const deliveryFee =
    quote.kind === "flat" ? quote.fee : keepQuoted ? Number(order.delivery_fee) : 0;

  if (!(await expireOpenCheckout(order))) {
    return { error: "This order is already being paid" };
  }

  const { error: deliveryError } = await admin.from("order_deliveries").upsert({
    order_id: order.id,
    buyer_id: order.buyer_id,
    method: values.method,
    area,
    address: values.method === "courier" ? values.address : null,
    instructions: values.method === "courier" ? values.instructions || null : null,
    recipient_name: values.method === "courier" ? values.recipientName : null,
    recipient_phone: values.method === "courier" ? values.recipientPhone : null,
    leave_at_door: values.method === "courier" ? values.leaveAtDoor : false,
    quote_status: quoteStatus,
    handover_code: existing?.handover_code ?? newHandoverCode(),
  });
  if (deliveryError) {
    console.error("saveDeliveryAndPay delivery error:", deliveryError);
    return { error: "Could not save the delivery details" };
  }

  const fees = calculateFees(Number(order.item_price), Number(order.fee_rate), deliveryFee);
  const orderFields: Record<string, unknown> = {
    delivery_method: values.method,
    delivery_area: area,
    delivery_fee: fees.deliveryFee,
    total: fees.total,
    stripe_checkout_session_id: null,
  };
  if (quoteStatus === "pending" && existing?.quote_status !== "pending") {
    const maxDeadline =
      new Date(order.created_at).getTime() + PAYMENT_DEADLINE_MAX_HOURS * 3_600_000;
    const quoteDeadline = Math.min(
      Date.now() + QUOTE_RESPONSE_HOURS * 3_600_000,
      maxDeadline,
    );
    const currentDeadline = order.payment_due_at
      ? new Date(order.payment_due_at).getTime()
      : 0;
    if (quoteDeadline > currentDeadline) {
      orderFields.payment_due_at = new Date(quoteDeadline).toISOString();
    }
  }

  const { data: updated } = await admin
    .from("orders")
    .update(orderFields)
    .eq("id", order.id)
    .eq("status", "awaiting_payment")
    .select("*")
    .maybeSingle();
  if (!updated) return { error: "The order changed. Reload and try again." };

  revalidatePath(`/dashboard/orders/${order.id}`);
  if (quoteStatus === "pending") return { pendingQuote: true as const };

  return createCheckoutForOrder(updated as Order, await getLocale());
}

const codeSchema = z.string().trim().regex(/^[0-9]{6}$/);

export async function confirmHandover(orderId: string, rawCode: string) {
  const user = await currentUser();
  if (!user) return { error: "Unauthorized" };

  if (!(await checkRateLimit(`handover:${user.id}`, 10, 60000))) {
    return { error: "Too many requests. Please try again later." };
  }

  const code = codeSchema.safeParse(rawCode);
  if (!code.success) return { error: "Enter the 6-digit code" };

  const admin = createAdminClient();
  const [{ data: orderRow }, { data: deliveryRow }] = await Promise.all([
    admin.from("orders").select("*").eq("id", orderId).maybeSingle(),
    admin.from("order_deliveries").select("*").eq("order_id", orderId).maybeSingle(),
  ]);
  const order = orderRow as Order | null;
  const delivery = deliveryRow as OrderDelivery | null;

  if (!order || order.seller_id !== user.id || !delivery) {
    return { error: "Order not found" };
  }
  if (delivery.method !== "local_pickup") {
    return { error: "This order is delivered by courier" };
  }
  if (!["paid", "awaiting_pickup"].includes(order.status)) {
    return { error: "This order is not waiting for pickup" };
  }
  if (delivery.code_attempts >= HANDOVER_CODE_MAX_ATTEMPTS) {
    return { error: "Too many wrong codes. Contact support." };
  }

  const { data: allowed, error: attemptError } = await admin.rpc("consume_handover_attempt", {
    p_order_id: order.id,
    p_max_attempts: HANDOVER_CODE_MAX_ATTEMPTS,
  });
  if (attemptError) {
    console.error("confirmHandover attempt error:", attemptError);
    return { error: "Could not check the code. Try again." };
  }
  if (allowed !== true) {
    return { error: "Too many wrong codes. Contact support." };
  }

  if (delivery.handover_code !== code.data) {
    return { error: "The code is not correct" };
  }

  const result = await transitionOrder(
    order,
    "delivered",
    { id: user.id, role: "seller" },
    { note: "Handed over in person with the buyer's code" },
  );
  if (!result.ok) return { error: result.error };

  revalidatePath(`/dashboard/orders/${order.id}`);
  return { success: true };
}
