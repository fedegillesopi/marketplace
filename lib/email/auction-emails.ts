import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { EmailContent, EmailLocale } from "./layout";
import { localePath, money, when } from "./order-emails";
import { getRecipient, sendEmail } from "./send";

type Built = { subject: string; content: EmailContent };

export type AuctionEndResult = "no_bids" | "reserve_not_met" | "unpaid";

type OutbidInfo = {
  title: string;
  listingId: string;
  currentPrice: number;
  endsAt: string;
};

function outbidEmail(info: OutbidInfo, locale: EmailLocale): Built {
  const ar = locale === "ar";
  const price = money(info.currentPrice);
  const ends = when(info.endsAt, locale);
  return {
    subject: ar ? `تمت المزايدة عليك: ${info.title}` : `You've been outbid: ${info.title}`,
    content: {
      locale,
      preheader: ar ? `السعر الحالي ${price}.` : `The current price is ${price}.`,
      title: ar ? "تمت المزايدة عليك" : "You've been outbid",
      paragraphs: [
        ar
          ? `وضع شخص آخر حدًا أقصى أعلى على ${info.title}. السعر الحالي ${price}.`
          : `Someone placed a higher maximum bid on ${info.title}. The current price is ${price}.`,
        ar
          ? `ينتهي المزاد في ${ends}. ضع حدًا أقصى أعلى لتعود إلى الصدارة.`
          : `The auction ends on ${ends}. Place a higher maximum to get back in front.`,
      ],
      rows: [
        [ar ? "المنتج" : "Item", info.title],
        [ar ? "السعر الحالي" : "Current price", price],
        [ar ? "ينتهي في" : "Ends", ends],
      ],
      button: {
        label: ar ? "زايد مرة أخرى" : "Bid again",
        url: localePath(locale, `/listings/${info.listingId}`),
        tone: "money",
      },
    },
  };
}

function sellerEndedEmail(
  title: string,
  result: AuctionEndResult,
  locale: EmailLocale,
): Built {
  const ar = locale === "ar";
  const copy = {
    no_bids: {
      subject: ar ? `انتهى مزادك دون مزايدات: ${title}` : `Your auction ended with no bids: ${title}`,
      body: ar
        ? `انتهى مزاد ${title} دون أي مزايدة.`
        : `The auction for ${title} ended without any bids.`,
    },
    reserve_not_met: {
      subject: ar ? `لم يبلغ مزادك السعر الأدنى: ${title}` : `Your auction ended below the reserve: ${title}`,
      body: ar
        ? `انتهى مزاد ${title} دون أن تصل أعلى مزايدة إلى السعر الأدنى الذي حددته، لذلك لم يُبَع.`
        : `The auction for ${title} ended without the highest bid reaching your reserve, so it wasn't sold.`,
    },
    unpaid: {
      subject: ar ? `لم يُبَع منتجك: ${title}` : `Your item wasn't sold: ${title}`,
      body: ar
        ? `لم يدفع الفائز في مزاد ${title} ولم يتبقَّ مزايد آخر مؤهل، لذلك لم يُبَع.`
        : `The winner of the auction for ${title} didn't pay and there was no other eligible bidder, so it wasn't sold.`,
    },
  }[result];

  return {
    subject: copy.subject,
    content: {
      locale,
      preheader: copy.body,
      title: ar ? "انتهى المزاد دون بيع" : "Your auction ended without a sale",
      paragraphs: [
        copy.body,
        ar
          ? "يمكنك إعادة نشر المنتج من لوحة التحكم. لم تُحتسب أي عمولة."
          : "You can relist it from your dashboard. No fee was charged.",
      ],
      rows: [[ar ? "المنتج" : "Item", title]],
      button: {
        label: ar ? "الذهاب إلى لوحة التحكم" : "Go to dashboard",
        url: localePath(locale, "/dashboard"),
      },
    },
  };
}

export function previewAuctionEmail(
  name: string,
  locale: EmailLocale,
): Built | null {
  const title = "IKEA Poäng armchair, oak and beige";
  if (name === "auction_outbid") {
    return outbidEmail(
      {
        title,
        listingId: "l",
        currentPrice: 475,
        endsAt: new Date(Date.now() + 3_600_000 * 5).toISOString(),
      },
      locale,
    );
  }
  const match = name.match(/^auction_ended_(no_bids|reserve_not_met|unpaid)_seller$/);
  if (match) return sellerEndedEmail(title, match[1] as AuctionEndResult, locale);
  return null;
}

async function loadAuctionInfo(auctionId: string) {
  const db = createAdminClient();
  const { data } = await db
    .from("auctions")
    .select("id, status, current_price, ends_at, listing:listing_id(id, title, user_id)")
    .eq("id", auctionId)
    .maybeSingle();
  if (!data) return null;
  const listing = data.listing as unknown as
    | { id: string; title: string; user_id: string }
    | null;
  if (!listing) return null;
  return {
    status: data.status as string,
    currentPrice: Number(data.current_price),
    endsAt: data.ends_at as string,
    listing,
  };
}

export async function notifyOutbidEvents(auctionId?: string, limit = 100) {
  const db = createAdminClient();
  let query = db
    .from("auction_outbid_events")
    .select("auction_id, user_id")
    .is("notified_at", null)
    .order("created_at")
    .limit(limit);
  if (auctionId) query = query.eq("auction_id", auctionId);
  const { data: pending } = await query;

  const pairs = new Map<string, { auctionId: string; userId: string }>();
  for (const row of pending ?? []) {
    pairs.set(`${row.auction_id}:${row.user_id}`, {
      auctionId: row.auction_id as string,
      userId: row.user_id as string,
    });
  }

  let sent = 0;
  for (const pair of pairs.values()) {
    try {
      const { data: claimed } = await db
        .from("auction_outbid_events")
        .update({ notified_at: new Date().toISOString() })
        .eq("auction_id", pair.auctionId)
        .eq("user_id", pair.userId)
        .is("notified_at", null)
        .select("id");
      if (!claimed?.length) continue;

      const [info, { data: priv }] = await Promise.all([
        loadAuctionInfo(pair.auctionId),
        db
          .from("auction_private")
          .select("leader_id")
          .eq("auction_id", pair.auctionId)
          .maybeSingle(),
      ]);
      if (!info || info.status !== "live") continue;
      if (new Date(info.endsAt) <= new Date()) continue;
      if (priv?.leader_id === pair.userId) continue;

      const to = await getRecipient(pair.userId);
      if (!to) continue;
      const built = outbidEmail(
        {
          title: info.listing.title,
          listingId: info.listing.id,
          currentPrice: info.currentPrice,
          endsAt: info.endsAt,
        },
        to.locale,
      );
      const ok = await sendEmail({
        to,
        ...built,
        type: "auction_outbid",
        idempotencyKey: `outbid-${claimed[0].id}`,
      });
      if (ok) sent++;
    } catch (err) {
      console.error("notifyOutbidEvents failed:", pair.auctionId, err);
    }
  }
  return sent;
}

export async function notifyAuctionEndedSeller(
  auctionId: string,
  result: AuctionEndResult,
) {
  const info = await loadAuctionInfo(auctionId);
  if (!info) return;
  const to = await getRecipient(info.listing.user_id);
  if (!to) return;
  const built = sellerEndedEmail(info.listing.title, result, to.locale);
  await sendEmail({
    to,
    ...built,
    type: `auction_ended_${result}_seller`,
    idempotencyKey: `auction-${auctionId}-ended-${result}-seller`,
  });
}
