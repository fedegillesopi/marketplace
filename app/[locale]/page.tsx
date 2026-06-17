import { Header } from "@/components/layout/header";
import { ListingGrid } from "@/components/listings/listing-grid";
import { CategoryFilter } from "@/components/filters/category-filter";
import { PriceRangeFilter } from "@/components/filters/price-range-filter";
import { getListings, getCategories } from "@/lib/db/queries";
import { getTranslations } from "next-intl/server";

type Props = {
  searchParams: Promise<{ category?: string; minPrice?: string; maxPrice?: string }>;
};

export default async function HomePage({ searchParams }: Props) {
  const t = await getTranslations("home");
  const { category, minPrice, maxPrice } = await searchParams;

  const categories = await getCategories();
  const { listings } = await getListings({
    category,
    minPrice: minPrice ? Number(minPrice) : undefined,
    maxPrice: maxPrice ? Number(maxPrice) : undefined,
  });

  return (
    <>
      <Header />
      <main className="flex-1">
        <section className="bg-gradient-to-b from-primary/5 to-background py-16 md:py-24">
          <div className="container mx-auto px-4 text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-4">
              {t("heroTitle")}
            </h1>
            <p className="text-lg text-muted-foreground mb-8 max-w-xl mx-auto">
              {t("heroSubtitle")}
            </p>
          </div>
        </section>

        <section className="container mx-auto px-4 py-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <CategoryFilter categories={categories} current={category} />
            <PriceRangeFilter />
          </div>

          <ListingGrid listings={listings} />
        </section>
      </main>
    </>
  );
}
