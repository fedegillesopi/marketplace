import { Link } from "@/i18n/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getTranslations } from "next-intl/server";
import { latestAuction, type ListingWithDetails } from "@/lib/db/types";
import { Gavel, MapPin, Image as ImageIcon } from "lucide-react";

type Props = {
  listing: ListingWithDetails;
};

export async function ListingCard({ listing }: Props) {
  const t = await getTranslations("auction");
  const ct = await getTranslations("common");
  const auction = latestAuction(listing);
  const live = auction?.status === "live" ? auction : null;
  const hoursLeft = live ? Math.max(0, Math.floor((Date.parse(live.ends_at) - Date.now()) / 3_600_000)) : 0;
  const mainImage = listing.images?.find((img) => img.order === 0)?.url;

  return (
    <Link href={`/listings/${listing.id}`}>
      <Card className="group overflow-hidden transition-all hover:shadow-lg h-full">
        <div className="aspect-[4/3] relative bg-muted overflow-hidden">
          {mainImage ? (
            <img
              src={mainImage}
              alt={listing.title}
              className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              <ImageIcon className="h-12 w-12" />
            </div>
          )}
          {listing.condition === "new" && (
            <Badge className="absolute top-2 start-2" variant="success">
              {ct("new")}
            </Badge>
          )}
        </div>
        <CardContent className="p-4">
          <p className="text-xs text-muted-foreground mb-1">
            {listing.category?.name}
          </p>
          <h3 className="font-semibold line-clamp-1 mb-1">{listing.title}</h3>
          {live ? (
            <div>
              <p className="text-lg font-bold text-primary">
                {listing.currency} {Number(live.current_price).toLocaleString()}
              </p>
              <p className="flex items-center gap-1 text-xs text-text-secondary">
                <Gavel className="h-3 w-3" strokeWidth={1} />
                {t("bids", { count: live.bid_count })} ·{" "}
                {hoursLeft >= 24
                  ? t("endsInDays", { days: Math.floor(hoursLeft / 24) })
                  : t("endsInHours", { hours: hoursLeft })}
              </p>
            </div>
          ) : (
            <p className="text-lg font-bold text-primary">
              {listing.currency} {Number(listing.price).toLocaleString()}
            </p>
          )}
          {listing.location && (
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-2">
              <MapPin className="h-3 w-3" />
              {listing.location}
            </p>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
