import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { DashboardListingCard } from "@/components/listings/dashboard-listing-card";
import { getUserListings } from "@/lib/db/queries";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Plus, CreditCard, Package } from "lucide-react";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const t = await getTranslations("dashboard");
  const ct = await getTranslations("common");
  const listings = await getUserListings(user.id);

  const active = listings.filter((l) => l.status === "active");
  const draft = listings.filter((l) => l.status === "draft");
  const sold = listings.filter((l) => l.status === "sold");
  const reserved = listings.filter((l) => l.status === "reserved");
  const expired = listings.filter((l) => l.status === "expired");

  return (
    <>
      <main className="container mx-auto px-4 py-8 space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">{t("myListings")}</h1>
            <p className="text-muted-foreground">
              {ct("listings")}: {listings.length}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/dashboard/orders">
              <Button variant="outline" className="gap-2">
                <Package className="h-4 w-4" strokeWidth={1} />
                {t("orders")}
              </Button>
            </Link>
            <Link href="/dashboard/stripe">
              <Button variant="outline" className="gap-2">
                <CreditCard className="h-4 w-4" />
                Payments
              </Button>
            </Link>
            <Link href="/dashboard/new">
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                {ct("createListing")}
              </Button>
            </Link>
          </div>
        </div>

        {listings.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground">
            <p className="text-lg mb-4">{ct("noListingsYet")}</p>
            <Link href="/dashboard/new">
              <Button>{ct("createYourFirst")}</Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {active.length > 0 && (
              <section>
                <h2 className="text-lg font-semibold mb-4">
                  {t("active", { count: active.length })}
                </h2>
                <div className="space-y-4">
                  {active.map((listing) => (
                    <DashboardListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
              </section>
            )}

            {reserved.length > 0 && (
              <section>
                <h2 className="text-lg font-semibold mb-4">
                  {t("reserved", { count: reserved.length })}
                </h2>
                <div className="space-y-4">
                  {reserved.map((listing) => (
                    <DashboardListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
              </section>
            )}

            {expired.length > 0 && (
              <section>
                <h2 className="text-lg font-semibold mb-4">
                  {t("expired", { count: expired.length })}
                </h2>
                <div className="space-y-4">
                  {expired.map((listing) => (
                    <DashboardListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
              </section>
            )}

            {draft.length > 0 && (
              <section>
                <h2 className="text-lg font-semibold mb-4">
                  {t("draft", { count: draft.length })}
                </h2>
                <div className="space-y-4">
                  {draft.map((listing) => (
                    <DashboardListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
              </section>
            )}

            {sold.length > 0 && (
              <section>
                <h2 className="text-lg font-semibold mb-4">
                  {t("sold", { count: sold.length })}
                </h2>
                <div className="space-y-4">
                  {sold.map((listing) => (
                    <DashboardListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </>
  );
}
