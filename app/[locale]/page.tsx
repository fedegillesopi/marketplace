import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  ArrowRight,
  Check,
  Gavel,
  HandCoins,
  MessageCircle,
  PackageCheck,
  Search,
  ShieldCheck,
  ShoppingCart,
  Truck,
  X,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getListings } from "@/lib/db/queries";
import {
  AUCTION_DURATION_DAYS,
  DELIVERY_FLAT_FEES_AED,
  OFFER_EXPIRY_HOURS,
} from "@/lib/marketplace";
import { Button } from "@/components/ui/button";
import { ListingCard } from "@/components/listings/listing-card";
import { CategoryCards } from "@/components/marketing/category-cards";
import { CtaBand } from "@/components/marketing/cta-band";
import { Container, SectionHeading } from "@/components/marketing/section";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.home");
  return { title: t("metaTitle"), description: t("subtitle") };
}

export default async function HomePage() {
  const t = await getTranslations("marketing.home");
  const ct = await getTranslations("marketing.common");
  const { listings } = await getListings({ pageSize: 8 });
  const heroImages = listings
    .map((listing) => listing.images?.slice().sort((a, b) => a.order - b.order)[0]?.url)
    .filter((url): url is string => Boolean(url))
    .slice(0, 4);

  const trust = [
    { icon: ShieldCheck, text: ct("trustHeld") },
    { icon: Truck, text: ct("trustDelivery") },
    { icon: MessageCircle, text: ct("trustPrivate") },
  ];

  const steps = [
    { icon: Search, title: t("step1Title"), body: t("step1Body") },
    { icon: ShieldCheck, title: t("step2Title"), body: t("step2Body") },
    {
      icon: PackageCheck,
      title: t("step3Title"),
      body: t("step3Body", { fee: DELIVERY_FLAT_FEES_AED.small }),
    },
  ];

  const formats = [
    { icon: ShoppingCart, title: t("formatBuyTitle"), body: t("formatBuyBody") },
    {
      icon: HandCoins,
      title: t("formatOfferTitle"),
      body: t("formatOfferBody", { hours: OFFER_EXPIRY_HOURS }),
    },
    {
      icon: Gavel,
      title: t("formatAuctionTitle"),
      body: t("formatAuctionBody", { min: Math.min(...AUCTION_DURATION_DAYS), max: Math.max(...AUCTION_DURATION_DAYS) }),
    },
  ];

  const before = [t("before1"), t("before2"), t("before3"), t("before4")];
  const after = [t("after1"), t("after2"), t("after3"), t("after4")];

  return (
    <main className="flex-1 bg-cream">
      <section className="overflow-hidden">
        <Container className="grid items-center gap-10 py-14 md:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col gap-6">
            <p className="w-fit rounded-full bg-primary-light px-3 py-1 text-sm font-medium text-primary-main">
              {t("eyebrow")}
            </p>
            <h1 className="text-balance text-4xl font-bold tracking-tight text-text-primary md:text-6xl">
              {t("title")}
            </h1>
            <p className="max-w-xl text-body-1 text-text-secondary md:text-lg">
              {t("subtitle")}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/listings">
                <Button size="lg">{ct("ctaBrowse")}</Button>
              </Link>
              <Link href="/dashboard/new">
                <Button size="lg" variant="outline" className="border-primary-main bg-transparent text-primary-main hover:bg-primary-light">
                  {ct("ctaSell")}
                </Button>
              </Link>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              {trust.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2 text-sm text-text-secondary">
                  <Icon className="size-4 text-primary-main" strokeWidth={1} />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto grid w-full max-w-md grid-cols-2 gap-4 lg:max-w-none" aria-hidden="true">
            <div className="absolute -end-10 -top-10 size-48 rounded-full bg-primary-light" />
            <div className="absolute -bottom-8 -start-8 size-40 rounded-full bg-sand" />
            {[0, 1, 2, 3].map((index) => (
              <div
                key={index}
                className={`relative aspect-[4/5] overflow-hidden rounded-2 border border-sand-line bg-sand shadow-lg ${index % 2 === 1 ? "translate-y-8" : ""}`}
              >
                {heroImages[index] ? (
                  <img src={heroImages[index]} alt="" className="size-full object-cover" />
                ) : (
                  <div className="flex size-full items-end bg-gradient-to-br from-primary-light to-sand p-4">
                    <span className="h-2 w-2/3 rounded-full bg-cream" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </Container>
      </section>

      {listings.length > 0 && (
        <section className="border-y border-sand-line bg-others-white py-14">
          <Container className="flex flex-col gap-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <SectionHeading title={t("latestTitle")} body={t("latestBody")} />
              <Link
                href="/listings"
                className="flex items-center gap-1 text-sm font-medium text-primary-main hover:underline"
              >
                {ct("seeAll")}
                <ArrowRight className="size-4 rtl:rotate-180" strokeWidth={1} />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {listings.slice(0, 8).map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          </Container>
        </section>
      )}

      <section className="py-16 md:py-20">
        <Container className="flex flex-col gap-10">
          <SectionHeading title={t("problemTitle")} body={t("problemBody")} />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-4 rounded-2 border border-sand-line bg-others-white p-6 md:p-8">
              <p className="text-sm font-medium uppercase tracking-wider text-text-secondary">
                {t("beforeLabel")}
              </p>
              <ul className="flex flex-col gap-3">
                {before.map((item) => (
                  <li key={item} className="flex gap-3 text-text-primary">
                    <X className="mt-0.5 size-5 shrink-0 text-text-secondary" strokeWidth={1} />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-4 rounded-2 bg-primary-dark p-6 md:p-8">
              <p className="text-sm font-medium uppercase tracking-wider text-primary-light">
                {t("afterLabel")}
              </p>
              <ul className="flex flex-col gap-3">
                {after.map((item) => (
                  <li key={item} className="flex gap-3 text-cream">
                    <Check className="mt-0.5 size-5 shrink-0 text-primary-light" strokeWidth={1} />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-y border-sand-line bg-others-white py-16 md:py-20">
        <Container className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <div className="flex flex-col gap-6">
            <SectionHeading eyebrow={t("stepsEyebrow")} title={t("stepsTitle")} body={t("stepsBody")} />
            <Link
              href="/how-it-works"
              className="flex w-fit items-center gap-1 text-sm font-medium text-primary-main hover:underline"
            >
              {t("stepsLink")}
              <ArrowRight className="size-4 rtl:rotate-180" strokeWidth={1} />
            </Link>
          </div>
          <ol className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
            {steps.map(({ icon: Icon, title, body }, index) => (
              <li key={title} className="flex gap-4 rounded-2 bg-cream p-5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-main text-cream">
                  <Icon className="size-5" strokeWidth={1} />
                </span>
                <div className="flex flex-col gap-1">
                  <p className="text-xs font-medium text-text-secondary">
                    {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3 className="font-semibold text-text-primary">{title}</h3>
                  <p className="text-sm text-text-secondary">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="py-16 md:py-20">
        <Container className="flex flex-col gap-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading title={t("categoriesTitle")} body={t("categoriesBody")} />
            <Link
              href="/categories"
              className="flex items-center gap-1 text-sm font-medium text-primary-main hover:underline"
            >
              {ct("seeAll")}
              <ArrowRight className="size-4 rtl:rotate-180" strokeWidth={1} />
            </Link>
          </div>
          <CategoryCards />
        </Container>
      </section>

      <section className="bg-primary-dark py-16 md:py-20">
        <Container className="flex flex-col gap-10">
          <div className="flex max-w-2xl flex-col gap-3">
            <h2 className="text-balance text-3xl font-bold tracking-tight text-cream md:text-4xl">
              {t("formatsTitle")}
            </h2>
            <p className="text-body-1 text-primary-light md:text-lg">{t("formatsBody")}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {formats.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex flex-col gap-3 rounded-2 bg-primary-main p-6">
                <Icon className="size-7 text-cream" strokeWidth={1} />
                <h3 className="text-lg font-semibold text-cream">{title}</h3>
                <p className="text-sm text-primary-light md:text-base">{body}</p>
              </div>
            ))}
          </div>
          <Link
            href="/features"
            className="flex w-fit items-center gap-1 text-sm font-medium text-cream hover:underline"
          >
            {t("featuresLink")}
            <ArrowRight className="size-4 rtl:rotate-180" strokeWidth={1} />
          </Link>
        </Container>
      </section>

      <CtaBand />
    </main>
  );
}
