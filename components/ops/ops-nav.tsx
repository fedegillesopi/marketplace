"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/ops", key: "orders" },
  { href: "/ops/deliveries", key: "deliveries" },
] as const;

export function OpsNav() {
  const t = useTranslations("ops.nav");
  const pathname = usePathname();
  const active = pathname.startsWith("/ops/deliveries") ? "/ops/deliveries" : "/ops";

  return (
    <nav className="border-b border-sand-line bg-others-white" aria-label={t("label")}>
      <div className="container mx-auto flex items-center gap-1 overflow-x-auto px-4">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-3 text-sm transition-colors",
              active === tab.href
                ? "border-primary-main font-medium text-primary-main"
                : "border-transparent text-text-secondary hover:text-text-primary",
            )}
          >
            {t(tab.key)}
          </Link>
        ))}
        <span className="flex items-center gap-1.5 whitespace-nowrap px-3 py-3 text-sm text-text-secondary/60">
          {t("drivers")}
          <span className="rounded-full bg-sand px-1.5 text-[10px] uppercase tracking-wider text-text-secondary">
            {t("soon")}
          </span>
        </span>
      </div>
    </nav>
  );
}
