"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod/v4";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { MAX_BID_AED } from "@/lib/marketplace";
import { notifyOutbidEvents } from "@/lib/email/auction-emails";
import { ACCOUNT_RESTRICTED, restrictedError } from "@/lib/auctions/strikes";

const bidSchema = z.object({
  auctionId: z.string().uuid(),
  listingId: z.string().uuid(),
  maxAmount: z.coerce.number().finite().positive().max(MAX_BID_AED),
});

const BID_ERRORS: Record<string, string> = {
  auction_not_started: "This auction hasn't started yet",
  invalid_amount: "Enter a valid amount",
  auction_closed: "This auction has ended",
  auction_not_found: "Auction not found",
  own_auction: "You cannot bid on your own product",
  must_exceed_your_max: "Your new maximum must be higher than your current one",
  not_authenticated: "Unauthorized",
};

export async function placeBid(input: z.infer<typeof bidSchema>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  if (!(await checkRateLimit(`bid:${user.id}`, 20, 60000))) {
    return { error: "Too many bids. Please wait a moment." };
  }

  const parsed = bidSchema.safeParse(input);
  if (!parsed.success) return { error: "Enter a valid amount" };

  const db = await createDbClient();
  const { data, error } = await db.rpc("place_bid", {
    p_auction_id: parsed.data.auctionId,
    p_max: parsed.data.maxAmount,
  });

  if (error) {
    const tooLow = error.message.match(/bid_too_low:([\d.]+)/);
    if (tooLow) return { error: "bid_too_low", minimum: Number(tooLow[1]) };
    if (error.message.includes(ACCOUNT_RESTRICTED)) return restrictedError();
    const key = Object.keys(BID_ERRORS).find((code) =>
      error.message.includes(code),
    );
    return { error: key ? BID_ERRORS[key] : "Could not place the bid" };
  }

  const auctionId = parsed.data.auctionId;
  after(async () => {
    try {
      await notifyOutbidEvents(auctionId);
    } catch (err) {
      console.error("notifyOutbidEvents failed:", auctionId, err);
    }
  });

  revalidatePath(`/listings/${parsed.data.listingId}`);
  return {
    success: true,
    leading: Boolean((data as { leading?: boolean } | null)?.leading),
    extended: Boolean((data as { extended?: boolean } | null)?.extended),
  };
}
