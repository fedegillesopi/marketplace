import { getTranslations } from "next-intl/server";
import { ArrowRight, Car, Shirt, Smartphone, Sofa } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCategoryShowcase } from "@/lib/db/queries";
import { SHOWCASE_CATEGORIES } from "@/lib/marketplace";
import { cn } from "@/lib/utils";

const ICONS = {
  electronics: Smartphone,
  fashion: Shirt,
  home_garden: Sofa,
  vehicles: Car,
} as const;

export async function CategoryCards({ detailed = false }: { detailed?: boolean }) {
  const t = await getTranslations("marketing.categories");
  const showcase = await getCategoryShowcase(SHOWCASE_CATEGORIES.map((c) => c.slug));

  return (
    <div
      className={cn(
        "grid gap-4 sm:grid-cols-2",
        detailed ? "lg:grid-cols-2" : "lg:grid-cols-4",
      )}
    >
      {SHOWCASE_CATEGORIES.map(({ slug, key }) => {
        const Icon = ICONS[key];
        const info = showcase[slug];
        return (
          <Link
            key={slug}
            href={`/listings?category=${slug}`}
            className="group flex flex-col overflow-hidden rounded-2 border border-sand-line bg-others-white transition-shadow hover:shadow-lg"
          >
            <div
              className={cn(
                "relative overflow-hidden bg-sand",
                detailed ? "aspect-[16/9]" : "aspect-[4/3]",
              )}
            >
              {info?.imageUrl ? (
                <img
                  src={info.imageUrl}
                  alt=""
                  className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="flex size-full items-center justify-center">
                  <div className="absolute -end-8 -top-8 size-32 rounded-full bg-primary-light" />
                  <div className="absolute -bottom-10 -start-6 size-28 rounded-full bg-cream" />
                  <Icon className="relative size-14 text-primary-main" strokeWidth={1} />
                </div>
              )}
              <span className="absolute start-3 top-3 flex size-10 items-center justify-center rounded-full bg-primary-main text-cream shadow">
                <Icon className="size-5" strokeWidth={1} />
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-2 p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-text-primary">{t(`${key}.name`)}</h3>
                <ArrowRight
                  className="size-4 text-primary-main transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1"
                  strokeWidth={1}
                />
              </div>
              <p className="text-sm text-text-secondary">{t(`${key}.examples`)}</p>
              {detailed && (
                <p className="text-sm text-text-primary">{t(`${key}.body`)}</p>
              )}
              <p className="mt-auto pt-2 text-xs font-medium text-primary-main">
                {t("count", { count: info?.count ?? 0 })}
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
