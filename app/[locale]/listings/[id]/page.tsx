import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { getListingById, getListings } from "@/lib/db/queries";
import { ListingGrid } from "@/components/listings/listing-grid";
import { MapPin, Calendar, ChevronLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { ContactSellerButton } from "@/components/chat/contact-seller-button";
import { BuyNowButton } from "@/components/stripe/buy-now-button";
import { getOpenOrderForListing } from "@/lib/db/order-queries";
import { getAuctionView } from "@/lib/db/auction-queries";
import { AuctionPanel } from "@/components/auctions/auction-panel";
import { SellerRatingBlock } from "@/components/ratings/seller-rating-block";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ListingDetailPage({ params }: Props) {
  const ct = await getTranslations("common");
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let listing;
  try {
    listing = await getListingById(id);
  } catch {
    notFound();
  }

  const isOwner = user?.id === listing.user_id;
  const openOrder = user ? await getOpenOrderForListing(listing.id) : null;

  if (!listing || (listing.status !== "active" && !isOwner && !openOrder)) {
    notFound();
  }

  const ot = await getTranslations("orders");

  const dt = await getTranslations("delivery");
  const at = await getTranslations("auction");
  const auctionView = listing.sale_format !== "buy_now" ? await getAuctionView(listing.id) : null;
  const liveAuction = auctionView?.auction.status === "live" ? auctionView.auction : null;
  const canBuyNow =
    listing.status === "active" &&
    listing.sale_format !== "auction" &&
    !(liveAuction && liveAuction.bid_count > 0);

  const statusVariant =
    listing.status === "active"
      ? "success"
      : listing.status === "sold"
        ? "destructive"
        : "warning";

  return (
    <>
      <main className="container mx-auto px-4 py-6">
        <Link href={isOwner ? "/dashboard" : "/listings"}>
          <Button variant="ghost" size="sm" className="mb-4 gap-2">
            <ChevronLeft className="h-4 w-4" />
            {ct("back")}
          </Button>
        </Link>

        <div className="grid md:grid-cols-2 gap-8">
          <div>
            <div className="aspect-[4/3] bg-muted rounded-lg overflow-hidden">
              {listing.images && listing.images.length > 0 ? (
                <img
                  src={listing.images[0].url}
                  alt={listing.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  No image
                </div>
              )}
            </div>

            {listing.images && listing.images.length > 1 && (
              <div className="flex gap-2 mt-4 overflow-x-auto">
                {listing.images.map((img) => (
                  <img
                    key={img.id}
                    src={img.url}
                    alt=""
                    className="w-20 h-20 object-cover rounded-md border flex-shrink-0"
                  />
                ))}
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Badge variant={statusVariant as "success" | "destructive" | "warning"}>
                  {ct(listing.status)}
                </Badge>
                <Badge variant="outline">{listing.category?.name}</Badge>
              </div>
              <h1 className="text-3xl font-bold">{listing.title}</h1>
            </div>

            {listing.sale_format !== "auction" && (
              <p className="text-3xl font-bold text-primary">
                {listing.sale_format === "both" && (
                  <span className="me-2 text-base font-normal text-text-secondary">{at("buyItNow")}</span>
                )}
                {listing.currency} {Number(listing.price).toLocaleString()}
              </p>
            )}

            {auctionView && (listing.status === "active" || isOwner || openOrder) && (
              <AuctionPanel
                auction={auctionView.auction}
                position={auctionView.position}
                listingId={listing.id}
                mode={isOwner ? "owner" : user ? "bidder" : "guest"}
              />
            )}

            <p className="text-muted-foreground whitespace-pre-wrap">
              {listing.description}
            </p>

            <div className="space-y-2 text-sm text-muted-foreground">
              {listing.location && (
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4" />
                  {listing.location}
                </p>
              )}
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                {new Date(listing.created_at).toLocaleDateString()}
              </p>
              <p>
                {ct("condition")}: {ct(listing.condition)}
              </p>
              <p>{listing.allows_local_pickup ? dt("courierOrPickup") : dt("courierOnly")}</p>
            </div>

            <SellerRatingBlock sellerId={listing.user_id} />

            {openOrder ? (
              <div className="border-t pt-4">
                <Link href={`/dashboard/orders/${openOrder.id}`}>
                  <Button variant="outline" className="w-full">
                    {ot("order")}: {ot(`statuses.${openOrder.status}`)}
                  </Button>
                </Link>
              </div>
            ) : isOwner ? (
              <div className="border-t pt-4">
                <Link href={`/dashboard/${listing.id}/edit`}>
                  <Button variant="outline">{ct("edit")}</Button>
                </Link>
              </div>
            ) : user ? (
              <div className="border-t pt-4 space-y-3">
                {canBuyNow && <BuyNowButton listingId={listing.id} />}
                {canBuyNow && <ContactSellerButton listingId={listing.id} intent="offer" />}
                <ContactSellerButton listingId={listing.id} />
              </div>
            ) : (
              <div className="border-t pt-4 space-y-3">
                {canBuyNow && (
                  <Link href="/auth/login">
                    <Button variant="money" className="w-full">{at("logInToBuy")}</Button>
                  </Link>
                )}
                <Link href="/auth/login">
                  <Button variant="outline" className="w-full">{at("logInToContact")}</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </main>

      {listing.category_id && (
        <RelatedListings categoryId={listing.category_id} currentId={listing.id} />
      )}
    </>
  );
}

async function RelatedListings({ categoryId, currentId }: { categoryId: string; currentId: string }) {
  const lt = await getTranslations("listing");
  const { listings } = await getListings({
    category: categoryId,
    pageSize: 4,
  });
  const filtered = listings.filter((l) => l.id !== currentId);

  if (filtered.length === 0) return null;

  return (
    <section className="container mx-auto px-4 pb-12">
      <h2 className="text-xl font-bold mb-6">{lt("similar")}</h2>
      <ListingGrid listings={filtered} />
    </section>
  );
}
