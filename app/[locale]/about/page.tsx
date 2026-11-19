import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HeartHandshake, MapPin, Scale } from "lucide-react";
import { Container, SectionHeading } from "@/components/marketing/section";
import { FeatureCard } from "@/components/marketing/feature-card";
import { CtaBand } from "@/components/marketing/cta-band";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.about");
  return { title: t("metaTitle"), description: t("intro") };
}

export default async function AboutPage() {
  const t = await getTranslations("marketing.about");

  const story = [
    { label: t("beforeLabel"), title: t("sellersTitle"), body: t("sellersBody"), dark: false },
    { label: t("beforeLabel"), title: t("buyersTitle"), body: t("buyersBody"), dark: false },
    { label: t("nowLabel"), title: t("nowTitle"), body: t("nowBody"), dark: true },
  ];

  const values = [
    { icon: Scale, title: t("value1Title"), body: t("value1Body") },
    { icon: HeartHandshake, title: t("value2Title"), body: t("value2Body") },
    { icon: MapPin, title: t("value3Title"), body: t("value3Body") },
  ];

  return (
    <main className="flex-1 bg-cream">
      <section className="border-b border-sand-line">
        <Container className="grid gap-10 py-14 md:py-20 lg:grid-cols-[1.3fr_1fr] lg:items-end">
          <div className="flex flex-col gap-5">
            <p className="text-sm font-medium uppercase tracking-wider text-primary-main">{t("eyebrow")}</p>
            <h1 className="text-balance text-4xl font-bold tracking-tight text-text-primary md:text-5xl">
              {t("title")}
            </h1>
            <p className="max-w-xl text-body-1 text-text-secondary md:text-lg">{t("intro")}</p>
          </div>
          <blockquote className="rounded-2 bg-primary-light p-6 md:p-8">
            <p className="text-lg font-medium text-primary-dark md:text-xl">{t("quote")}</p>
            <footer className="mt-3 text-sm text-primary-main">{t("quoteBy")}</footer>
          </blockquote>
        </Container>
      </section>

      <section className="py-14 md:py-20">
        <Container className="grid gap-4 md:grid-cols-3">
          {story.map((card) => (
            <div
              key={card.title}
              className={
                card.dark
                  ? "flex flex-col gap-3 rounded-2 bg-primary-main p-6 md:p-8"
                  : "flex flex-col gap-3 rounded-2 border border-sand-line bg-others-white p-6 md:p-8"
              }
            >
              <p className={card.dark ? "text-sm font-medium text-primary-light" : "text-sm font-medium text-text-secondary"}>
                {card.label}
              </p>
              <h2 className={card.dark ? "text-xl font-semibold text-cream" : "text-xl font-semibold text-text-primary"}>
                {card.title}
              </h2>
              <p className={card.dark ? "text-primary-light" : "text-text-secondary"}>{card.body}</p>
            </div>
          ))}
        </Container>
      </section>

      <section className="border-y border-sand-line bg-others-white py-14 md:py-20">
        <Container className="grid gap-10 lg:grid-cols-2">
          <SectionHeading title={t("missionTitle")} body={t("missionBody")} />
          <div className="flex flex-col gap-4 text-text-secondary md:text-lg">
            <p>{t("opiBody1")}</p>
            <p>{t("opiBody2")}</p>
          </div>
        </Container>
      </section>

      <section className="py-14 md:py-20">
        <Container className="flex flex-col gap-8">
          <SectionHeading title={t("valuesTitle")} />
          <div className="grid gap-4 md:grid-cols-3">
            {values.map((value) => (
              <FeatureCard key={value.title} icon={value.icon} title={value.title} body={value.body} />
            ))}
          </div>
        </Container>
      </section>

      <CtaBand />
    </main>
  );
}
