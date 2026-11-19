import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  Banknote,
  Camera,
  CreditCard,
  Handshake,
  MessageCircle,
  PackageCheck,
  Search,
  ShoppingCart,
  Truck,
} from "lucide-react";
import {
  DELIVERY_FLAT_FEES_AED,
  DUBAI_AREAS,
  MAX_LISTING_IMAGES,
  NEW_SELLER_PAYOUT_HOLD_HOURS,
  NEW_SELLER_SALES_THRESHOLD,
  PAYOUT_HOLD_HOURS,
  PLATFORM_FEE_RATE,
} from "@/lib/marketplace";
import { Container, PageHeader, SectionHeading } from "@/components/marketing/section";
import { StepList } from "@/components/marketing/step-list";
import { CtaBand } from "@/components/marketing/cta-band";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.how");
  return { title: t("metaTitle"), description: t("intro") };
}

export default async function HowItWorksPage() {
  const t = await getTranslations("marketing.how");
  const fee = Math.round(PLATFORM_FEE_RATE * 100);

  const buying = [
    { icon: Search, title: t("buy1Title"), body: t("buy1Body") },
    { icon: ShoppingCart, title: t("buy2Title"), body: t("buy2Body") },
    {
      icon: Truck,
      title: t("buy3Title"),
      body: t("buy3Body", {
        areas: DUBAI_AREAS.length - 1,
        small: DELIVERY_FLAT_FEES_AED.small,
      }),
    },
    { icon: CreditCard, title: t("buy4Title"), body: t("buy4Body") },
    { icon: PackageCheck, title: t("buy5Title"), body: t("buy5Body") },
  ];

  const selling = [
    { icon: Camera, title: t("sell1Title"), body: t("sell1Body", { photos: MAX_LISTING_IMAGES, fee }) },
    { icon: MessageCircle, title: t("sell2Title"), body: t("sell2Body") },
    { icon: Handshake, title: t("sell3Title"), body: t("sell3Body") },
    {
      icon: Banknote,
      title: t("sell4Title"),
      body: t("sell4Body", {
        hold: PAYOUT_HOLD_HOURS,
        newHold: NEW_SELLER_PAYOUT_HOLD_HOURS,
        threshold: NEW_SELLER_SALES_THRESHOLD,
      }),
    },
  ];

  const money = [
    { label: t("money1Label"), body: t("money1Body") },
    { label: t("money2Label"), body: t("money2Body") },
    { label: t("money3Label"), body: t("money3Body") },
    { label: t("money4Label"), body: t("money4Body", { hold: PAYOUT_HOLD_HOURS }) },
  ];

  return (
    <main className="flex-1 bg-cream">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} body={t("intro")} />

      <section className="py-14 md:py-20">
        <Container className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-8 rounded-2 border border-sand-line bg-others-white p-6 md:p-8">
            <SectionHeading eyebrow={t("buyingEyebrow")} title={t("buyingTitle")} />
            <StepList steps={buying} />
          </div>
          <div className="flex flex-col gap-8 rounded-2 border border-sand-line bg-others-white p-6 md:p-8">
            <SectionHeading eyebrow={t("sellingEyebrow")} title={t("sellingTitle")} />
            <StepList steps={selling} />
          </div>
        </Container>
      </section>

      <section className="border-t border-sand-line bg-others-white py-14 md:py-20">
        <Container className="flex flex-col gap-10">
          <SectionHeading title={t("moneyTitle")} body={t("moneyBody")} />
          <ol className="grid gap-4 md:grid-cols-4">
            {money.map((step, index) => (
              <li key={step.label} className="flex flex-col gap-3 rounded-2 bg-cream p-5">
                <div className="flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-full bg-primary-main text-sm font-semibold text-cream">
                    {index + 1}
                  </span>
                  <span className="h-px flex-1 bg-sand-line" aria-hidden="true" />
                </div>
                <h3 className="font-semibold text-text-primary">{step.label}</h3>
                <p className="text-sm text-text-secondary">{step.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <CtaBand />
    </main>
  );
}
