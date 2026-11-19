import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChevronDown } from "lucide-react";
import {
  AUCTION_DURATION_DAYS,
  AUCTION_PAYMENT_HOURS,
  DELIVERY_FLAT_FEES_AED,
  LEAVE_AT_DOOR_MAX_AED,
  NEW_SELLER_PAYOUT_HOLD_HOURS,
  NEW_SELLER_SALES_THRESHOLD,
  OFFER_EXPIRY_HOURS,
  OFFER_PAYMENT_HOURS,
  PAYOUT_HOLD_HOURS,
  PLATFORM_FEE_RATE,
} from "@/lib/marketplace";
import { Container, PageHeader } from "@/components/marketing/section";
import { CtaBand } from "@/components/marketing/cta-band";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.faq");
  return { title: t("metaTitle"), description: t("intro") };
}

const GROUPS = [
  { key: "buying", questions: ["buyCost", "whoHolds", "cancel", "notAsDescribed", "contact"] },
  { key: "selling", questions: ["sellCost", "sellerPaid", "payoutAccount", "handover"] },
  { key: "delivery", questions: ["whereDeliver", "howLong", "leaveDoor", "pickup"] },
  { key: "auctions", questions: ["auctionHow", "auctionWin", "offers"] },
] as const;

export default async function FaqPage() {
  const t = await getTranslations("marketing.faq");
  const values = {
    fee: Math.round(PLATFORM_FEE_RATE * 100),
    small: DELIVERY_FLAT_FEES_AED.small,
    medium: DELIVERY_FLAT_FEES_AED.medium,
    large: DELIVERY_FLAT_FEES_AED.large,
    hold: PAYOUT_HOLD_HOURS,
    newHold: NEW_SELLER_PAYOUT_HOLD_HOURS,
    threshold: NEW_SELLER_SALES_THRESHOLD,
    max: LEAVE_AT_DOOR_MAX_AED,
    minDays: Math.min(...AUCTION_DURATION_DAYS),
    maxDays: Math.max(...AUCTION_DURATION_DAYS),
    auctionHours: AUCTION_PAYMENT_HOURS,
    offerHours: OFFER_EXPIRY_HOURS,
    payHours: OFFER_PAYMENT_HOURS,
  };

  return (
    <main className="flex-1 bg-cream">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} body={t("intro")} />

      <section className="py-14 md:py-16">
        <Container className="grid gap-10 lg:grid-cols-[220px_1fr]">
          <nav aria-label={t("title")} className="hidden lg:block">
            <ul className="sticky top-28 flex flex-col gap-2">
              {GROUPS.map((group) => (
                <li key={group.key}>
                  <a href={`#${group.key}`} className="text-sm text-text-secondary hover:text-primary-main">
                    {t(`groups.${group.key}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex flex-col gap-10">
            {GROUPS.map((group) => (
              <div key={group.key} id={group.key} className="flex scroll-mt-28 flex-col gap-4">
                <h2 className="text-2xl font-bold text-text-primary">{t(`groups.${group.key}`)}</h2>
                <div className="flex flex-col gap-3">
                  {group.questions.map((question) => (
                    <details
                      key={question}
                      className="group rounded-2 border border-sand-line bg-others-white open:shadow-sm"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-medium text-text-primary [&::-webkit-details-marker]:hidden">
                        {t(`q.${question}`)}
                        <ChevronDown
                          className="size-5 shrink-0 text-primary-main transition-transform group-open:rotate-180"
                          strokeWidth={1}
                        />
                      </summary>
                      <p className="px-5 pb-5 text-text-secondary">{t(`a.${question}`, values)}</p>
                    </details>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <CtaBand />
    </main>
  );
}
