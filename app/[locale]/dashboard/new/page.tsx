import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Header } from "@/components/layout/header";
import { ListingForm } from "@/components/listings/listing-form";
import { getCategories, getSubcategories } from "@/lib/db/queries";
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
  const categories = await getCategories();

  const subcategories: Record<string, Awaited<ReturnType<typeof getSubcategories>>> = {};
  for (const cat of categories) {
    subcategories[cat.id] = await getSubcategories(cat.id);
  }

  return (
    <>
      <Header />
      <main className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-8">{t("createTitle")}</h1>
        <ListingForm categories={categories} subcategories={subcategories} />
      </main>
    </>
  );
}
