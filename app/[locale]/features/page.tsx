import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  Calculator,
  DoorOpen,
  Gavel,
  HandCoins,
  KeyRound,
  Languages,
  LockKeyhole,
  MessageCircle,
  ShieldCheck,
  Truck,
  type LucideIcon,
} from "lucide-react";
import {
  AUCTION_DURATION_DAYS,
  DUBAI_AREAS,
  LEAVE_AT_DOOR_MAX_AED,
  MAX_LISTING_IMAGES,
  OFFER_EXPIRY_HOURS,
  PLATFORM_FEE_RATE,
} from "@/lib/marketplace";
import { Container, PageHeader, SectionHeading } from "@/components/marketing/section";
import { FeatureCard } from "@/components/marketing/feature-card";
import { CtaBand } from "@/components/marketing/cta-band";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.features");
  return { title: t("metaTitle"), description: t("intro") };
}

type Feature = { icon: LucideIcon; title: string; body: string };

export default async function FeaturesPage() {
  const t = await getTranslations("marketing.features");
  const fee = Math.round(PLATFORM_FEE_RATE * 100);

  const groups: { title: string; body: string; items: Feature[] }[] = [
    {
      title: t("trustTitle"),
      body: t("trustBody"),
      items: [
        { icon: ShieldCheck, title: t("heldTitle"), body: t("heldBody") },
        { icon: LockKeyhole, title: t("privateTitle"), body: t("privateBody") },
        { icon: MessageCircle, title: t("chatTitle"), body: t("chatBody") },
      ],
    },
    {
      title: t("buyTitle"),
      body: t("buyBody"),
      items: [
        { icon: HandCoins, title: t("offersTitle"), body: t("offersBody", { hours: OFFER_EXPIRY_HOURS }) },
        { icon: Gavel, title: t("auctionsTitle"), body: t("auctionsBody", { min: Math.min(...AUCTION_DURATION_DAYS), max: Math.max(...AUCTION_DURATION_DAYS) }) },
        { icon: Calculator, title: t("feeTitle"), body: t("feeBody", { fee, photos: MAX_LISTING_IMAGES }) },
      ],
    },
    {
      title: t("deliveryTitle"),
      body: t("deliveryBody"),
      items: [
        { icon: Truck, title: t("courierTitle"), body: t("courierBody", { areas: DUBAI_AREAS.length - 1 }) },
        { icon: KeyRound, title: t("pickupTitle"), body: t("pickupBody") },
        { icon: DoorOpen, title: t("doorTitle"), body: t("doorBody", { max: LEAVE_AT_DOOR_MAX_AED }) },
      ],
    },
  ];

  return (
    <main className="flex-1 bg-cream">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} body={t("intro")} />

      {groups.map((group, index) => (
        <section
          key={group.title}
          className={index % 2 === 1 ? "border-y border-sand-line bg-others-white py-14 md:py-16" : "py-14 md:py-16"}
        >
          <Container className="flex flex-col gap-8">
            <SectionHeading title={group.title} body={group.body} />
            <div className="grid gap-4 md:grid-cols-3">
              {group.items.map((item, itemIndex) => (
                <FeatureCard
                  key={item.title}
                  icon={item.icon}
                  title={item.title}
                  body={item.body}
                  tone={index === 0 && itemIndex === 0 ? "dark" : "light"}
                />
              ))}
            </div>
          </Container>
        </section>
      ))}

      <section className="py-14 md:py-16">
        <Container>
          <div className="flex flex-col items-start gap-4 rounded-2 border border-sand-line bg-others-white p-6 md:flex-row md:items-center md:p-8">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary-main">
              <Languages className="size-6" strokeWidth={1} />
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold text-text-primary">{t("languagesTitle")}</h2>
              <p className="text-text-secondary">{t("languagesBody")}</p>
            </div>
          </div>
        </Container>
      </section>

      <CtaBand />
    </main>
  );
}
