import { Header } from "@/components/layout/header";
import { ListingGrid } from "@/components/listings/listing-grid";
import { CategoryFilter } from "@/components/filters/category-filter";
import { PriceRangeFilter } from "@/components/filters/price-range-filter";
import { getListings, getCategories } from "@/lib/db/queries";
import { getTranslations } from "next-intl/server";

type Props = {
  searchParams: Promise<{ category?: string; minPrice?: string; maxPrice?: string }>;
};

export default async function ListingsPage({ searchParams }: Props) {
  const t = await getTranslations("common");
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
      <main className="container mx-auto px-4 py-8 space-y-6">
        <h1 className="text-2xl font-bold">{t("listings")}</h1>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <CategoryFilter categories={categories} current={category} />
          <PriceRangeFilter />
        </div>

        <ListingGrid listings={listings} />
      </main>
    </>
  );
}
