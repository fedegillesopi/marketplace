"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

const bidSchema = z.object({
  auctionId: z.string().uuid(),
  listingId: z.string().uuid(),
  maxAmount: z.coerce.number().positive().max(10_000_000),
});

const BID_ERRORS: Record<string, string> = {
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
    const key = Object.keys(BID_ERRORS).find((code) =>
      error.message.includes(code),
    );
    return { error: key ? BID_ERRORS[key] : "Could not place the bid" };
  }

  revalidatePath(`/listings/${parsed.data.listingId}`);
  return {
    success: true,
    leading: Boolean((data as { leading?: boolean } | null)?.leading),
  };
}
