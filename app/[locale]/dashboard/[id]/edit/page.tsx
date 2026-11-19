import { createClient, createDbClient } from "@/lib/supabase/server";
import { latestAuction, type ItemSize, type ListingCondition, type SaleFormat, type WeightBand } from "@/lib/db/types";
import { getAuctionReserve } from "@/lib/auctions/service";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { ListingForm } from "@/components/listings/listing-form";
import { getCategoriesWithSubcategories } from "@/lib/db/queries";
import { getTranslations } from "next-intl/server";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function EditListingPage({ params }: Props) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }
  const { id } = await params;

  const db = await createDbClient();
  const { data: listing, error } = await db
    .from("listings")
    .select("*, images:listing_images(*), pickup:listing_pickups(address, pickup_window), auctions(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !listing) {
    notFound();
  }

  const t = await getTranslations("listing");
  const { categories, subcategories } = await getCategoriesWithSubcategories();

  const auction = latestAuction(listing);
  const auctionReserve = auction ? await getAuctionReserve(auction.id) : null;

  const initialData = {
    id: listing.id,
    title: listing.title,
    description: listing.description,
    price: listing.price,
    condition: listing.condition as ListingCondition,
    category_id: listing.category_id,
    location: listing.location,
    item_size: listing.item_size as ItemSize,
    weight_band: listing.weight_band as WeightBand,
    pickup_address: listing.pickup?.address ?? "",
    allows_local_pickup: listing.allows_local_pickup ?? false,
    pickup_window: listing.pickup?.pickup_window ?? null,
    sale_format: listing.sale_format as SaleFormat,
    auction_starting_price: auction ? Number(auction.starting_price) : null,
    auction_reserve_price: auctionReserve,
    auction_duration_days: auction
      ? Math.round((Date.parse(auction.ends_at) - Date.parse(auction.starts_at)) / 86_400_000)
      : null,
    bidding_started: Boolean(auction && auction.status === "live" && auction.bid_count > 0),
    images: listing.images?.map((img: { url: string }) => ({ url: img.url })) || [],
  };

  return (
    <>
      <main className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-8">{t("editTitle")}</h1>
        <ListingForm
          categories={categories}
          subcategories={subcategories}
          initialData={initialData}
        />
      </main>
    </>
  );
}
