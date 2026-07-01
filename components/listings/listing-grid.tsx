import { useTranslations } from "next-intl";
import { ListingCard } from "./listing-card";
import type { ListingWithDetails } from "@/lib/db/types";

type Props = {
  listings: ListingWithDetails[];
};

export function ListingGrid({ listings }: Props) {
  const t = useTranslations("common");

  if (listings.length === 0) {
    return (
      <div className="text-center py-20 text-muted-foreground">
        <p className="text-lg">{t("noResults")}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {listings.map((listing) => (
        <ListingCard key={listing.id} listing={listing} />
      ))}
    </div>
  );
}
