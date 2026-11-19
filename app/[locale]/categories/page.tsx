import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Container, PageHeader } from "@/components/marketing/section";
import { CategoryCards } from "@/components/marketing/category-cards";
import { CtaBand } from "@/components/marketing/cta-band";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.categories");
  return { title: t("metaTitle"), description: t("intro") };
}

export default async function CategoriesPage() {
  const t = await getTranslations("marketing.categories");

  return (
    <main className="flex-1 bg-cream">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} body={t("intro")} />
      <section className="py-14 md:py-16">
        <Container>
          <CategoryCards detailed />
        </Container>
      </section>
      <CtaBand />
    </main>
  );
}
