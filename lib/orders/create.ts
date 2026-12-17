import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  getStripe,
  orderReference,
  platformMetadata,
  STRIPE_STATEMENT_SUFFIX,
} from "@/lib/stripe";
import { getPathname } from "@/i18n/navigation";
import {
  calculateFees,
  CHECKOUT_SESSION_MINUTES,
  toMinorUnits,
} from "@/lib/marketplace";
import { recordOrderEvent } from "./service";
import type { Order } from "@/lib/db/types";
import type { OrderActorRole } from "./status";

export type OrderSource = "buy_now" | "auction" | "offer";

export async function createPendingOrder(input: {
  listingId: string;
  buyerId: string;
  sellerId: string;
  price: number;
  source: OrderSource;
  paymentDueAt?: Date;
  actor: { id: string | null; role: OrderActorRole };
  note?: string;
  secondChance?: boolean;
}): Promise<{ order: Order } | { error: string; conflict?: boolean }> {
  const fees = calculateFees(input.price);
  const db = createAdminClient();

  const { data, error } = await db
    .from("orders")
    .insert({
      listing_id: input.listingId,
      buyer_id: input.buyerId,
      seller_id: input.sellerId,
      item_price: fees.itemPrice,
      delivery_fee: 0,
      fee_rate: fees.rate,
      platform_fee: fees.platformFee,
      seller_amount: fees.sellerAmount,
      total: fees.itemPrice,
      currency: "AED",
      status: "awaiting_payment",
      source: input.source,
      second_chance: input.secondChance ?? false,
      payment_due_at: input.paymentDueAt?.toISOString() ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      return {
        error: "This product is already being purchased",
        conflict: true,
      };
    }
    console.error("createPendingOrder error:", error);
    return { error: "Could not create the order" };
  }

  await recordOrderEvent(
    data.id,
    null,
    "awaiting_payment",
    input.actor,
    input.note,
  );
  return { order: data as Order };
}

export async function expireOpenCheckout(order: Order): Promise<boolean> {
  if (!order.stripe_checkout_session_id) return true;
  try {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.retrieve(
      order.stripe_checkout_session_id,
    );
    if (session.status === "complete") return false;
    if (session.status === "open")
      await stripe.checkout.sessions.expire(session.id);
    return true;
  } catch (err) {
    console.error("expireOpenCheckout error:", err);
    return false;
  }
}

export async function createCheckoutForOrder(
  order: Order,
  locale: string,
): Promise<{ url: string } | { error: string }> {
  const db = createAdminClient();
  const stripe = getStripe();

  if (order.stripe_checkout_session_id) {
    try {
      const existing = await stripe.checkout.sessions.retrieve(
        order.stripe_checkout_session_id,
      );
      if (existing.status === "open" && existing.url)
        return { url: existing.url };
    } catch (err) {
      console.error("Checkout session retrieve error:", err);
    }
  }

  const { data: listing } = await db
    .from("listings")
    .select("title, images:listing_images(url, order)")
    .eq("id", order.listing_id)
    .single();

  const images = (
    (listing?.images as { url: string; order: number }[] | null) ?? []
  )
    .sort((a, b) => a.order - b.order)
    .slice(0, 1)
    .map((img) => img.url);

  const minExpiry = Date.now() + CHECKOUT_SESSION_MINUTES * 60_000;
  const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        line_items: [
          {
            price_data: {
              currency: "aed",
              product_data: {
                name: listing?.title ?? "UAE Resell order",
                metadata: platformMetadata({ listing_id: order.listing_id }),
                images,
              },
              unit_amount: toMinorUnits(Number(order.item_price)),
            },
            quantity: 1,
          },
          ...(Number(order.delivery_fee) > 0
            ? [
                {
                  price_data: {
                    currency: "aed",
                    product_data: {
                      name: "Delivery",
                      metadata: platformMetadata({ order_id: order.id }),
                    },
                    unit_amount: toMinorUnits(Number(order.delivery_fee)),
                  },
                  quantity: 1,
                },
              ]
            : []),
        ],
        client_reference_id: order.id,
        payment_intent_data: {
          transfer_group: order.id,
          description: `UAE Resell ${orderReference(order.id)} · ${listing?.title ?? "order"}`.slice(0, 1000),
          statement_descriptor_suffix: STRIPE_STATEMENT_SUFFIX,
          metadata: platformMetadata({
            order_id: order.id,
            order_reference: orderReference(order.id),
            listing_id: order.listing_id,
            buyer_id: order.buyer_id,
            seller_id: order.seller_id,
            source: order.source,
          }),
        },
        expires_at: Math.floor(minExpiry / 1000),
        success_url: `${origin}${getPathname({ href: `/dashboard/orders/${order.id}`, locale })}?purchase=success`,
        cancel_url: `${origin}${getPathname({ href: `/dashboard/orders/${order.id}/checkout`, locale })}`,
        metadata: platformMetadata({
          order_id: order.id,
          order_reference: orderReference(order.id),
          listing_id: order.listing_id,
        }),
      },
      {
        idempotencyKey: `checkout-${order.id}-${toMinorUnits(Number(order.total))}-${new Date(order.updated_at).getTime()}`,
      },
    );

    const attach = db
      .from("orders")
      .update({ stripe_checkout_session_id: session.id })
      .eq("id", order.id)
      .eq("status", "awaiting_payment");
    const { data: attached } = await (order.stripe_checkout_session_id
      ? attach.eq("stripe_checkout_session_id", order.stripe_checkout_session_id)
      : attach.is("stripe_checkout_session_id", null)
    )
      .select("id")
      .maybeSingle();

    if (!attached) {
      await stripe.checkout.sessions.expire(session.id).catch((err) => {
        console.error("Could not expire unattached checkout:", session.id, err);
      });
      return { error: "This order changed. Reload the page and try again." };
    }

    return session.url
      ? { url: session.url }
      : { error: "Could not start checkout" };
  } catch (err) {
    console.error("Checkout session error:", err);
    return { error: "Could not start checkout" };
  }
}
