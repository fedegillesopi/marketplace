"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteListing, relistListing } from "@/lib/actions/listings";
import { toast } from "sonner";
import type { ListingWithDetails } from "@/lib/db/types";
import { Pencil, Trash2, MapPin, Image as ImageIcon, Loader2 } from "lucide-react";
import { Link } from "@/i18n/navigation";

type Props = {
  listing: ListingWithDetails;
};

export function DashboardListingCard({ listing }: Props) {
  const t = useTranslations("common");
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  const [relisting, setRelisting] = useState(false);

  const handleDelete = async () => {
    if (!confirm(t("deleteConfirmation"))) return;
    setDeleting(true);
    const result = await deleteListing(listing.id);
    if ("error" in result && result.error) {
      toast.error(result.error);
      setDeleting(false);
      return;
    }
    router.refresh();
  };

  const handleRelist = async () => {
    setRelisting(true);
    const result = await relistListing(listing.id);
    setRelisting(false);
    if ("error" in result && result.error) {
      toast.error(result.error);
      return;
    }
    router.refresh();
  };

  const statusVariant =
    listing.status === "active"
      ? "success"
      : listing.status === "sold"
        ? "destructive"
        : "warning";

  const mainImage = listing.images?.[0]?.url;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col sm:flex-row">
        <div className="w-full sm:w-48 h-48 sm:h-auto bg-muted flex-shrink-0">
          {mainImage ? (
            <img
              src={mainImage}
              alt={listing.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              <ImageIcon className="h-10 w-10" />
            </div>
          )}
        </div>

        <CardContent className="flex-1 p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant={statusVariant as "success" | "destructive" | "warning"}>
                    {t(listing.status)}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {listing.category?.name}
                  </span>
                </div>
                <Link href={`/listings/${listing.id}`}>
                  <h3 className="font-semibold hover:underline">{listing.title}</h3>
                </Link>
              </div>
              <p className="text-lg font-bold text-primary whitespace-nowrap">
                {listing.currency} {Number(listing.price).toLocaleString()}
              </p>
            </div>

            {listing.location && (
              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-2">
                <MapPin className="h-3 w-3" />
                {listing.location}
              </p>
            )}

            <p className="text-xs text-muted-foreground mt-1">
              {new Date(listing.created_at).toLocaleDateString()}
            </p>
          </div>

          <div className="flex items-center gap-2 mt-4">
            <Link href={`/dashboard/${listing.id}/edit`}>
              <Button variant="outline" size="sm" className="gap-2">
                <Pencil className="h-3 w-3" />
                {t("edit")}
              </Button>
            </Link>
            {listing.status === "expired" && (
              <Button size="sm" className="gap-2" onClick={handleRelist} disabled={relisting}>
                {relisting && <Loader2 className="h-3 w-3 animate-spin" />}
                {t("relist")}
              </Button>
            )}
            <Button
              variant="destructive"
              size="sm"
              className="gap-2"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
              {t("delete")}
            </Button>
          </div>
        </CardContent>
      </div>
    </Card>
  );
}
