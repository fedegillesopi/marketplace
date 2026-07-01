import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ListingForm } from "@/components/listings/listing-form";
import { getCategoriesWithSubcategories } from "@/lib/db/queries";
import { getTranslations } from "next-intl/server";

export default async function NewListingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }
  const t = await getTranslations("listing");
  const { categories, subcategories } = await getCategoriesWithSubcategories();

  return (
    <>
      <main className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-8">{t("createTitle")}</h1>
        <ListingForm categories={categories} subcategories={subcategories} />
      </main>
    </>
  );
}
