"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { createPendingOrder } from "@/lib/orders/create";
import {
  OFFER_EXPIRY_HOURS,
  OFFER_PAYMENT_HOURS,
  roundMoney,
} from "@/lib/marketplace";
import type { Offer } from "@/lib/db/types";
import { notifyOfferEvent } from "@/lib/email/order-emails";
import { isRestrictedBuyer, restrictedError } from "@/lib/auctions/strikes";

const amountSchema = z.coerce.number().positive().max(10_000_000);

async function currentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

type ListingForOffer = {
  id: string;
  user_id: string;
  price: number;
  status: string;
  sale_format: string;
  auctions: { status: string; bid_count: number }[] | null;
};

async function loadOfferableListing(
  listingId: string,
  sellerId: string,
): Promise<ListingForOffer | { error: string }> {
  const admin = createAdminClient();
  const { data: listing } = await admin
    .from("listings")
    .select(
      "id, user_id, price, status, sale_format, auctions(status, bid_count)",
    )
    .eq("id", listingId)
    .single();

  if (!listing || listing.status !== "active")
    return { error: "This product is no longer available" };
  if (listing.user_id !== sellerId)
    return { error: "This product is no longer available" };
  if (listing.sale_format === "auction")
    return { error: "Offers are not available on auctions" };

  const auctions = (listing.auctions as ListingForOffer["auctions"]) ?? [];
  if (
    auctions.some(
      (auction) => auction.status === "live" && auction.bid_count > 0,
    )
  ) {
    return { error: "Offers are closed once bidding has started" };
  }

  const { data: openOrder } = await admin
    .from("orders")
    .select("id")
    .eq("listing_id", listingId)
    .not("status", "in", "(payment_failed,cancelled,refunded)")
    .maybeSingle();
  if (openOrder) return { error: "This product is already being purchased" };

  return listing as ListingForOffer;
}

function validateAmount(
  raw: number,
  listing: ListingForOffer,
): number | { error: string } {
  const parsed = amountSchema.safeParse(raw);
  if (!parsed.success) return { error: "Enter a valid amount" };
  const amount = roundMoney(parsed.data);
  if (amount >= Number(listing.price)) {
    return { error: "An offer must be lower than the Buy it now price" };
  }
  return amount;
}

function expiresAt() {
  return new Date(Date.now() + OFFER_EXPIRY_HOURS * 3_600_000).toISOString();
}

export async function makeOffer(conversationId: string, rawAmount: number) {
  const user = await currentUser();
  if (!user) return { error: "Unauthorized" };
  if (await isRestrictedBuyer(user.id)) return restrictedError();

  if (!(await checkRateLimit(`offer:${user.id}`, 10, 60000))) {
    return { error: "Too many requests. Please try again later." };
  }

  const db = await createDbClient();
  const { data: conversation } = await db
    .from("conversations")
    .select("id, listing_id, buyer_id, seller_id")
    .eq("id", conversationId)
    .maybeSingle();

  if (!conversation || conversation.buyer_id !== user.id) {
    return { error: "Only the buyer can start an offer" };
  }

  const listing = await loadOfferableListing(conversation.listing_id, conversation.seller_id);
  if ("error" in listing) return listing;

  const amount = validateAmount(rawAmount, listing);
  if (typeof amount !== "number") return amount;

  await expireStaleOffers(conversationId);

  const admin = createAdminClient();
  const { data: created, error } = await admin
    .from("offers")
    .insert({
      conversation_id: conversation.id,
      listing_id: conversation.listing_id,
      buyer_id: conversation.buyer_id,
      seller_id: conversation.seller_id,
      proposed_by: user.id,
      amount,
      expires_at: expiresAt(),
    })
    .select("*")
    .single();

  if (error || !created) {
    if (error?.code === "23505")
      return { error: "There is already an open offer in this chat" };
    return { error: "Could not send the offer" };
  }
  await notifyOfferSafely(created as Offer, "received");

  revalidatePath(`/profile/chats/${conversationId}`);
  return { success: true };
}

const respondSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept") }),
  z.object({ action: z.literal("decline") }),
  z.object({ action: z.literal("counter"), amount: z.number() }),
]);

export async function respondToOffer(
  offerId: string,
  response: z.infer<typeof respondSchema>,
) {
  const user = await currentUser();
  if (!user) return { error: "Unauthorized" };

  const parsed = respondSchema.safeParse(response);
  if (!parsed.success) return { error: "Invalid request" };

  const admin = createAdminClient();
  const { data } = await admin
    .from("offers")
    .select("*")
    .eq("id", offerId)
    .maybeSingle();
  const offer = data as Offer | null;

  if (!offer || (offer.buyer_id !== user.id && offer.seller_id !== user.id)) {
    return { error: "Offer not found" };
  }
  if (
    offer.buyer_id === user.id &&
    parsed.data.action !== "decline" &&
    (await isRestrictedBuyer(user.id))
  ) {
    return restrictedError();
  }
  if (offer.proposed_by === user.id)
    return { error: "Wait for the other person to respond" };
  if (offer.status !== "pending")
    return { error: "This offer is no longer open" };
  if (new Date(offer.expires_at) <= new Date()) {
    await admin
      .from("offers")
      .update({ status: "expired" })
      .eq("id", offer.id)
      .eq("status", "pending");
    return { error: "This offer has expired" };
  }

  const close = async (
    status: Offer["status"],
    extra: Record<string, unknown> = {},
  ) => {
    const { data: updated } = await admin
      .from("offers")
      .update({ status, responded_at: new Date().toISOString(), ...extra })
      .eq("id", offer.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    return Boolean(updated);
  };

  if (parsed.data.action === "decline") {
    if (!(await close("declined")))
      return { error: "This offer is no longer open" };
    await notifyOfferSafely(offer, "declined");
  } else {
    const listing = await loadOfferableListing(offer.listing_id, offer.seller_id);
    if ("error" in listing) return listing;

    if (parsed.data.action === "counter") {
      const amount = validateAmount(parsed.data.amount, listing);
      if (typeof amount !== "number") return amount;
      if (!(await close("countered")))
        return { error: "This offer is no longer open" };

      const { data: counter, error } = await admin
        .from("offers")
        .insert({
          conversation_id: offer.conversation_id,
          listing_id: offer.listing_id,
          buyer_id: offer.buyer_id,
          seller_id: offer.seller_id,
          proposed_by: user.id,
          amount,
          parent_offer_id: offer.id,
          expires_at: expiresAt(),
        })
        .select("*")
        .single();
      if (error || !counter) return { error: "Could not send the counteroffer" };
      await notifyOfferSafely(counter as Offer, "countered");
    } else {
      if (!(await close("accepted")))
        return { error: "This offer is no longer open" };

      const created = await createPendingOrder({
        listingId: offer.listing_id,
        buyerId: offer.buyer_id,
        sellerId: offer.seller_id,
        price: Number(offer.amount),
        source: "offer",
        paymentDueAt: new Date(Date.now() + OFFER_PAYMENT_HOURS * 3_600_000),
        actor: {
          id: user.id,
          role: user.id === offer.buyer_id ? "buyer" : "seller",
        },
        note: "Offer accepted",
      });
      if ("error" in created) {
        const { error: revertError } = await admin
          .from("offers")
          .update({ status: "pending", responded_at: null })
          .eq("id", offer.id)
          .eq("status", "accepted")
          .is("order_id", null);
        if (revertError) {
          await admin
            .from("offers")
            .update({ status: "expired" })
            .eq("id", offer.id)
            .eq("status", "accepted")
            .is("order_id", null);
        }
        return { error: created.error };
      }

      await admin
        .from("offers")
        .update({ order_id: created.order.id })
        .eq("id", offer.id);
      await admin
        .from("listings")
        .update({ status: "reserved" })
        .eq("id", offer.listing_id);
    }
  }

  revalidatePath(`/profile/chats/${offer.conversation_id}`);
  return { success: true };
}

export async function withdrawOffer(offerId: string) {
  const user = await currentUser();
  if (!user) return { error: "Unauthorized" };

  const admin = createAdminClient();
  const { data } = await admin
    .from("offers")
    .update({ status: "withdrawn", responded_at: new Date().toISOString() })
    .eq("id", offerId)
    .eq("proposed_by", user.id)
    .eq("status", "pending")
    .select("conversation_id")
    .maybeSingle();

  if (!data) return { error: "This offer is no longer open" };
  revalidatePath(`/profile/chats/${data.conversation_id}`);
  return { success: true };
}

async function notifyOfferSafely(offer: Offer, event: "received" | "countered" | "declined") {
  try {
    await notifyOfferEvent(offer, event);
  } catch (err) {
    console.error("notifyOfferEvent failed:", offer.id, event, err);
  }
}

async function expireStaleOffers(conversationId: string) {
  const admin = createAdminClient();
  await admin
    .from("offers")
    .update({ status: "expired" })
    .eq("conversation_id", conversationId)
    .eq("status", "pending")
    .lte("expires_at", new Date().toISOString());
}

export async function getConversationOffers(
  conversationId: string,
): Promise<Offer[]> {
  const user = await currentUser();
  if (!user) return [];

  await expireStaleOffers(conversationId);

  const db = await createDbClient();
  const { data } = await db
    .from("offers")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at");
  return (data || []) as Offer[];
}
