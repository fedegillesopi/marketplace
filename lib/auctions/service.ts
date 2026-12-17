import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { AUCTION_PAYMENT_HOURS } from "@/lib/marketplace";
import { createPendingOrder, expireOpenCheckout } from "@/lib/orders/create";
import { releaseOrderPayout, transitionOrder } from "@/lib/orders/service";
import {
  notifyAuctionEndedSeller,
  notifyOutbidEvents,
  type AuctionEndResult,
} from "@/lib/email/auction-emails";
import type { Auction, Order } from "@/lib/db/types";

const SYSTEM = { id: null, role: "system" as const };

async function safeNotifySellerEnded(
  auctionId: string,
  result: AuctionEndResult,
) {
  try {
    await notifyAuctionEndedSeller(auctionId, result);
  } catch (err) {
    console.error("notifyAuctionEndedSeller failed:", auctionId, err);
  }
}

type AuctionConfig = {
  startingPrice: number;
  reservePrice?: number | null;
  durationDays: number;
};

export async function createAuctionForListing(
  listingId: string,
  config: AuctionConfig,
) {
  const db = createAdminClient();
  const startsAt = new Date();
  const endsAt = new Date(
    startsAt.getTime() + config.durationDays * 86_400_000,
  );
  const reserve =
    config.reservePrice && config.reservePrice > config.startingPrice
      ? config.reservePrice
      : null;

  const { data: auction, error } = await db
    .from("auctions")
    .insert({
      listing_id: listingId,
      starting_price: config.startingPrice,
      current_price: config.startingPrice,
      has_reserve: reserve !== null,
      reserve_met: reserve === null,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .select("id")
    .single();

  if (error || !auction) {
    return {
      error:
        error?.code === "23505"
          ? "This product already has a live auction"
          : "Could not create the auction",
    };
  }

  const { error: privateError } = await db
    .from("auction_private")
    .insert({ auction_id: auction.id, reserve_price: reserve });
  if (privateError) {
    await db.from("auctions").delete().eq("id", auction.id);
    return { error: "Could not create the auction" };
  }

  return { auctionId: auction.id };
}

export async function getAuctionReserve(
  auctionId: string,
): Promise<number | null> {
  const db = createAdminClient();
  const { data } = await db
    .from("auction_private")
    .select("reserve_price")
    .eq("auction_id", auctionId)
    .maybeSingle();
  return data?.reserve_price ? Number(data.reserve_price) : null;
}

export async function updateAuctionBeforeBids(
  auctionId: string,
  config: AuctionConfig,
) {
  const db = createAdminClient();
  const { data: auction } = await db
    .from("auctions")
    .select("*")
    .eq("id", auctionId)
    .maybeSingle();
  if (!auction || auction.status !== "live" || auction.bid_count > 0) return;

  const reserve =
    config.reservePrice && config.reservePrice > config.startingPrice
      ? config.reservePrice
      : null;
  const endsAt = new Date(
    new Date(auction.starts_at).getTime() + config.durationDays * 86_400_000,
  );

  await db
    .from("auctions")
    .update({
      starting_price: config.startingPrice,
      current_price: config.startingPrice,
      has_reserve: reserve !== null,
      reserve_met: reserve === null,
      ends_at: endsAt > new Date() ? endsAt.toISOString() : auction.ends_at,
    })
    .eq("id", auctionId)
    .eq("bid_count", 0);
  await db
    .from("auction_private")
    .update({ reserve_price: reserve })
    .eq("auction_id", auctionId);
}

export async function cancelAuctionWithoutBids(
  auctionId: string,
): Promise<boolean> {
  const db = createAdminClient();
  const { data } = await db
    .from("auctions")
    .update({ status: "cancelled" })
    .eq("id", auctionId)
    .eq("status", "live")
    .eq("bid_count", 0)
    .select("id")
    .maybeSingle();
  return Boolean(data);
}

export async function closeAuction(
  auction: Pick<Auction, "id" | "listing_id" | "ends_at" | "status">,
) {
  if (auction.status !== "live" || new Date(auction.ends_at) > new Date())
    return;

  const db = createAdminClient();
  const { data: closed } = await db
    .from("auctions")
    .update({ status: "ended" })
    .eq("id", auction.id)
    .eq("status", "live")
    .lte("ends_at", new Date().toISOString())
    .select("*")
    .maybeSingle();
  if (!closed) return;

  const { data: priv } = await db
    .from("auction_private")
    .select("*")
    .eq("auction_id", auction.id)
    .single();

  const { data: listing } = await db
    .from("listings")
    .select("id, user_id")
    .eq("id", auction.listing_id)
    .single();
  if (!listing) return;

  const reserveMet =
    !priv?.reserve_price ||
    Number(priv.leader_max) >= Number(priv.reserve_price);

  if (!priv?.leader_id || !reserveMet) {
    const result = priv?.leader_id ? "reserve_not_met" : "no_bids";
    await db.from("auctions").update({ result }).eq("id", auction.id);
    await db
      .from("listings")
      .update({ status: "expired" })
      .eq("id", listing.id)
      .eq("status", "active");
    await safeNotifySellerEnded(auction.id, result);
    return;
  }

  await awardAuction(
    auction.id,
    listing,
    priv.leader_id,
    Number(closed.current_price),
    "Auction won",
  );
}

async function awardAuction(
  auctionId: string,
  listing: { id: string; user_id: string },
  winnerId: string,
  price: number,
  note: string,
  secondChance = false,
): Promise<boolean> {
  const db = createAdminClient();
  const created = await createPendingOrder({
    listingId: listing.id,
    buyerId: winnerId,
    sellerId: listing.user_id,
    price,
    source: "auction",
    paymentDueAt: new Date(Date.now() + AUCTION_PAYMENT_HOURS * 3_600_000),
    actor: SYSTEM,
    note,
    secondChance,
  });

  if ("error" in created) {
    console.error("awardAuction error:", created.error);
    return false;
  }

  await db
    .from("auction_private")
    .update({ winner_id: winnerId })
    .eq("auction_id", auctionId);
  await db.from("auctions").update({ result: "sold" }).eq("id", auctionId);
  await db.from("listings").update({ status: "reserved" }).eq("id", listing.id);
  return true;
}

export async function closeDueAuctions(limit = 50) {
  const db = createAdminClient();
  const { data } = await db
    .from("auctions")
    .select("id, listing_id, ends_at, status")
    .eq("status", "live")
    .lte("ends_at", new Date().toISOString())
    .limit(limit);

  for (const auction of data ?? []) {
    try {
      await closeAuction(auction as Auction);
    } catch (err) {
      console.error("closeAuction failed:", auction.id, err);
    }
  }
  return data?.length ?? 0;
}

export async function expireUnpaidOrders(limit = 50) {
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select("*")
    .eq("status", "awaiting_payment")
    .not("payment_due_at", "is", null)
    .lte("payment_due_at", new Date().toISOString())
    .limit(limit);

  for (const row of data ?? []) {
    const order = row as Order;
    try {
      if (!(await expireOpenCheckout(order))) continue;

      const result = await transitionOrder(order, "payment_failed", SYSTEM, {
        note: "Payment deadline passed",
      });
      if (!result.ok) continue;

      if (order.source !== "buy_now" && !order.second_chance) {
        await db.from("user_strikes").insert({
          user_id: order.buyer_id,
          reason: order.source === "auction" ? "unpaid_auction" : "unpaid_offer",
          order_id: order.id,
        });
      }

      if (order.source === "auction") {
        await offerToNextBidder(order);
      } else {
        await db
          .from("listings")
          .update({ status: "active" })
          .eq("id", order.listing_id)
          .eq("status", "reserved");
      }
    } catch (err) {
      console.error("expireUnpaidOrders failed:", order.id, err);
    }
  }
  return data?.length ?? 0;
}

async function offerToNextBidder(failed: Order) {
  const db = createAdminClient();

  const { data: auction } = await db
    .from("auctions")
    .select("id")
    .eq("listing_id", failed.listing_id)
    .eq("status", "ended")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const markUnpaid = async () => {
    if (auction)
      await db
        .from("auctions")
        .update({ result: "unpaid" })
        .eq("id", auction.id);
    await db
      .from("listings")
      .update({ status: "expired" })
      .eq("id", failed.listing_id)
      .eq("status", "reserved");
    if (auction) await safeNotifySellerEnded(auction.id, "unpaid");
  };

  if (!auction) return markUnpaid();

  const [
    { data: priv },
    { data: previous },
    { data: bids },
    { data: listing },
  ] = await Promise.all([
    db
      .from("auction_private")
      .select("reserve_price")
      .eq("auction_id", auction.id)
      .single(),
    db
      .from("orders")
      .select("buyer_id")
      .eq("listing_id", failed.listing_id)
      .eq("source", "auction"),
    db
      .from("bids")
      .select("bidder_id, max_amount")
      .eq("auction_id", auction.id)
      .order("max_amount", { ascending: false })
      .order("created_at"),
    db
      .from("listings")
      .select("id, user_id")
      .eq("id", failed.listing_id)
      .single(),
  ]);

  const excluded = new Set((previous ?? []).map((o) => o.buyer_id));
  const runnerUp = (bids ?? []).find((bid) => !excluded.has(bid.bidder_id));
  const reserve = priv?.reserve_price ? Number(priv.reserve_price) : null;

  if (
    !runnerUp ||
    !listing ||
    (reserve !== null && Number(runnerUp.max_amount) < reserve)
  ) {
    return markUnpaid();
  }

  const awarded = await awardAuction(
    auction.id,
    listing,
    runnerUp.bidder_id,
    Number(runnerUp.max_amount),
    "Second chance: the winning bidder did not pay",
    true,
  );
  if (!awarded) await markUnpaid();
}

export async function releaseDueOrders(limit = 25) {
  const db = createAdminClient();
  const { data } = await db
    .from("orders")
    .select("*")
    .eq("status", "delivered")
    .is("released_at", null)
    .not("release_after", "is", null)
    .lte("release_after", new Date().toISOString())
    .limit(limit);

  let released = 0;
  for (const row of data ?? []) {
    const order = row as Order;
    try {
      const result = await releaseOrderPayout(order, SYSTEM);
      if (result.ok) released++;
      else console.warn("Auto release skipped:", order.id, result.error);
    } catch (err) {
      console.error("Auto release failed:", order.id, err);
    }
  }
  return released;
}

export async function runMarketplaceMaintenance() {
  const closed = await closeDueAuctions();
  const expired = await expireUnpaidOrders();
  const released = await releaseDueOrders();
  let outbidNotified = 0;
  try {
    outbidNotified = await notifyOutbidEvents();
  } catch (err) {
    console.error("notifyOutbidEvents failed:", err);
  }
  return { closed, expired, released, outbidNotified };
}

export async function runPageMaintenance(scope: "all" | "orders" = "all") {
  try {
    if (scope === "all") await closeDueAuctions();
    await expireUnpaidOrders();
  } catch (err) {
    console.error("Page maintenance failed:", err);
  }
}
