import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { Header } from "@/components/layout/header";
import { ListingForm } from "@/components/listings/listing-form";
import { getCategories, getSubcategories } from "@/lib/db/queries";
import { getTranslations } from "next-intl/server";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function EditListingPage({ params }: Props) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }
  const { id } = await params;

  const { data: listing, error } = await supabase
    .from("listings")
    .select("*, images:listing_images(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !listing) {
    notFound();
  }

  const t = await getTranslations("listing");
  const categories = await getCategories();

  const subcategories: Record<string, Awaited<ReturnType<typeof getSubcategories>>> = {};
  for (const cat of categories) {
    subcategories[cat.id] = await getSubcategories(cat.id);
  }

  const initialData = {
    id: listing.id,
    title: listing.title,
    description: listing.description,
    price: listing.price,
    condition: listing.condition as "new" | "used",
    category_id: listing.category_id,
    location: listing.location,
    contact_email: listing.contact_email,
    contact_phone: listing.contact_phone,
    images: listing.images?.map((img: { url: string }) => ({ url: img.url })) || [],
  };

  return (
    <>
      <Header />
      <main className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-8">{t("editTitle")}</h1>
        <ListingForm
          categories={categories}
          subcategories={subcategories}
          initialData={initialData}
        />
      </main>
    </>
  );
}
