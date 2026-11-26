import { createClient, createDbClient } from "@/lib/supabase/server";
import { closeAuction } from "@/lib/auctions/service";
import type { Auction, AuctionPosition } from "./types";

export async function getAuctionView(
  listingId: string,
): Promise<{ auction: Auction; position: AuctionPosition | null } | null> {
  const supabase = await createClient();

  const fetchLatest = async () => {
    const { data } = await supabase
      .from("auctions")
      .select("*")
      .eq("listing_id", listingId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return (data as Auction | null) ?? null;
  };

  let auction = await fetchLatest();
  if (!auction) return null;

  if (auction.status === "live" && new Date(auction.ends_at) <= new Date()) {
    try {
      await closeAuction(auction);
      auction = (await fetchLatest()) ?? auction;
    } catch (err) {
      console.error("Lazy auction close failed:", err);
    }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let position: AuctionPosition | null = null;
  if (user) {
    const db = await createDbClient();
    const { data } = await db.rpc("my_auction_position", {
      p_auction_id: auction.id,
    });
    position = (data as AuctionPosition | null) ?? null;
  }

  return { auction, position };
}
