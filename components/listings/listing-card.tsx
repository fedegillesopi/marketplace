import { Link } from "@/i18n/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { ListingWithDetails } from "@/lib/db/types";
import { MapPin, Image as ImageIcon } from "lucide-react";

type Props = {
  listing: ListingWithDetails;
};

export function ListingCard({ listing }: Props) {
  const mainImage = listing.images?.find((img) => img.order === 0)?.url;
  const hasImages = listing.images && listing.images.length > 0;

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
            <Badge className="absolute top-2 left-2" variant="success">
              New
            </Badge>
          )}
        </div>
        <CardContent className="p-4">
          <p className="text-xs text-muted-foreground mb-1">
            {listing.category?.name}
          </p>
          <h3 className="font-semibold line-clamp-1 mb-1">{listing.title}</h3>
          <p className="text-lg font-bold text-primary">
            {listing.currency} {Number(listing.price).toLocaleString()}
          </p>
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
