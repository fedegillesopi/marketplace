import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { DashboardListingCard } from "@/components/listings/dashboard-listing-card";
import { getUserListings } from "@/lib/db/queries";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { AccountPage } from "@/components/account/account-page";
import { cn } from "@/lib/utils";
import type { ListingStatus } from "@/lib/db/types";

const TABS: ListingStatus[] = ["active", "reserved", "expired", "draft", "sold"];

type Props = { searchParams: Promise<{ status?: string }> };

export default async function MyListingsPage({ searchParams }: Props) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { status } = await searchParams;
  const [t, at, ct, listings] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("account"),
    getTranslations("common"),
    getUserListings(user.id),
  ]);

  const counts = Object.fromEntries(TABS.map((s) => [s, listings.filter((l) => l.status === s).length])) as Record<
    ListingStatus,
    number
  >;
  const current: ListingStatus = TABS.includes(status as ListingStatus)
    ? (status as ListingStatus)
    : counts.active > 0 || listings.length === 0
      ? "active"
      : (TABS.find((s) => counts[s] > 0) ?? "active");
  const shown = listings.filter((l) => l.status === current);

  return (
    <AccountPage
      title={t("myListings")}
      subtitle={at("listings.subtitle", { count: listings.length })}
      actions={
        <Link href="/dashboard/new">
          <Button className="gap-2">
            <Plus className="size-4" strokeWidth={1} />
            {ct("createListing")}
          </Button>
        </Link>
      }
    >
      <nav className="flex gap-1 overflow-x-auto border-b border-sand-line" aria-label={t("myListings")}>
        {TABS.map((tab) => (
          <Link
            key={tab}
            href={`/dashboard?status=${tab}`}
            className={cn(
              "whitespace-nowrap border-b-2 px-4 py-3 text-sm transition-colors",
              tab === current
                ? "border-primary-main font-medium text-primary-main"
                : "border-transparent text-text-secondary hover:text-text-primary",
            )}
          >
            {t(tab, { count: counts[tab] })}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2 border border-dashed border-sand-line bg-others-white px-6 py-16 text-center">
          <p className="text-lg font-semibold text-text-primary">
            {listings.length === 0 ? ct("noListingsYet") : at("listings.emptyTab")}
          </p>
          <Link href="/dashboard/new">
            <Button>{ct("createYourFirst")}</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((listing) => (
            <DashboardListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}
    </AccountPage>
  );
}
