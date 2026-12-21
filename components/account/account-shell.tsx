"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Banknote,
  BadgeCheck,
  Car,
  ClipboardList,
  LayoutGrid,
  Menu,
  MessageCircle,
  Package,
  PlusCircle,
  Route,
  ShieldCheck,
  ShoppingBag,
  Store,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type Item = { href: string; key: string; icon: LucideIcon; match?: (path: string, from: string | null) => boolean };
type Group = { key: string; items: Item[] };

const GROUPS: Group[] = [
  {
    key: "account",
    items: [
      { href: "/profile", key: "home", icon: LayoutGrid, match: (p) => p === "/profile" },
      { href: "/profile/details", key: "details", icon: UserRound },
    ],
  },
  {
    key: "buying",
    items: [
      {
        href: "/dashboard/orders",
        key: "purchases",
        icon: ShoppingBag,
        match: (p, from) => p === "/dashboard/orders" || (p.startsWith("/dashboard/orders/") && from !== "sales"),
      },
      { href: "/profile/chats", key: "messages", icon: MessageCircle },
    ],
  },
  {
    key: "selling",
    items: [
      {
        href: "/dashboard",
        key: "listings",
        icon: Store,
        match: (p) => p === "/dashboard" || /^\/dashboard\/[^/]+\/edit$/.test(p),
      },
      { href: "/dashboard/new", key: "newListing", icon: PlusCircle },
      {
        href: "/dashboard/sales",
        key: "sales",
        icon: Package,
        match: (p, from) => p === "/dashboard/sales" || (p.startsWith("/dashboard/orders/") && from === "sales"),
      },
      { href: "/dashboard/stripe", key: "payouts", icon: Banknote },
    ],
  },
];

const DRIVER_JOBS: Item = { href: "/drivers/jobs", key: "driverJobs", icon: Route };
const DRIVER_APPLICATION: Item = { href: "/drivers/apply", key: "driverApplication", icon: Car };

const ADMIN: Group = {
  key: "admin",
  items: [
    { href: "/ops", key: "operations", icon: ClipboardList, match: (p) => p === "/ops" || p.startsWith("/ops/orders") },
    { href: "/ops/deliveries", key: "deliveries", icon: ShieldCheck },
    { href: "/ops/drivers", key: "drivers", icon: BadgeCheck },
  ],
};

const BARE_ROUTES = [/\/checkout$/, /\/receipt$/];

export function AccountShell({
  isAdmin,
  isDriver,
  canSeeJobs,
  children,
}: {
  isAdmin: boolean;
  isDriver: boolean;
  canSeeJobs: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("account.nav");
  const pathname = usePathname();
  const from = useSearchParams().get("from");
  const [expanded, setExpanded] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  if (BARE_ROUTES.some((re) => re.test(pathname))) return <>{children}</>;

  const driving: Group = {
    key: "driving",
    items: canSeeJobs ? [DRIVER_JOBS, DRIVER_APPLICATION] : [DRIVER_APPLICATION],
  };
  const groups = [...GROUPS, ...(isDriver ? [driving] : []), ...(isAdmin ? [ADMIN] : [])];
  const active = (item: Item) =>
    item.match ? item.match(pathname, from) : pathname === item.href || pathname.startsWith(`${item.href}/`);
  const current = groups.flatMap((group) => group.items).find(active);

  return (
    <div className="flex flex-1 bg-cream">
      <aside
        className={cn(
          "sticky top-[72px] hidden h-[calc(100vh-72px)] shrink-0 flex-col overflow-y-auto border-e border-sand-line bg-others-white py-4 transition-[width] md:flex",
          expanded ? "w-60" : "w-16",
        )}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-label={t(expanded ? "collapse" : "expand")}
          aria-expanded={expanded}
          className="mx-3 mb-2 flex h-10 items-center gap-3 rounded-1 px-2 text-text-secondary hover:bg-sand/60"
        >
          <Menu className="size-5 shrink-0" strokeWidth={1} />
          {expanded && <span className="text-sm font-semibold text-text-primary">{t("title")}</span>}
        </button>
        <nav className="flex flex-col gap-4" aria-label={t("title")}>
          {groups.map((group) => (
            <div key={group.key} className="flex flex-col gap-1">
              {expanded ? (
                <p className="px-5 pt-2 text-xs font-medium uppercase tracking-wider text-text-secondary">
                  {t(`groups.${group.key}`)}
                </p>
              ) : (
                <span className="mx-4 my-1 h-px bg-sand-line" aria-hidden="true" />
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const on = active(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={expanded ? undefined : t(`items.${item.key}`)}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "mx-3 flex h-10 items-center gap-3 rounded-1 px-2 text-sm transition-colors",
                      on
                        ? "bg-primary-light font-medium text-primary-main"
                        : "text-text-primary hover:bg-sand/60",
                    )}
                  >
                    <Icon className="size-5 shrink-0" strokeWidth={1} />
                    {expanded && <span className="truncate">{t(`items.${item.key}`)}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-sand-line bg-others-white px-4 py-3 md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label={t("open")}
            aria-expanded={mobileOpen}
            className="flex size-10 items-center justify-center rounded-1 text-text-primary hover:bg-sand/60"
          >
            <Menu className="size-5" strokeWidth={1} />
          </button>
          <span className="truncate text-sm font-medium text-text-primary">
            {current ? t(`items.${current.key}`) : t("title")}
          </span>
        </div>

        {mobileOpen && (
          <div className="fixed inset-0 z-[60] flex flex-col bg-others-white md:hidden" role="dialog" aria-modal="true" aria-label={t("title")}>
            <div className="flex items-center justify-between border-b border-sand-line px-4 py-3">
              <span className="text-lg font-semibold text-text-primary">{t("title")}</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={t("close")}
                className="flex size-10 items-center justify-center rounded-1 text-text-primary hover:bg-sand/60"
              >
                <X className="size-5" strokeWidth={1} />
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-4 overflow-y-auto py-4" aria-label={t("title")}>
              {groups.map((group) => (
                <div key={group.key} className="flex flex-col gap-1">
                  <p className="px-5 pt-2 text-xs font-medium uppercase tracking-wider text-text-secondary">
                    {t(`groups.${group.key}`)}
                  </p>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const on = active(item);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        aria-current={on ? "page" : undefined}
                        className={cn(
                          "mx-3 flex h-12 items-center gap-3 rounded-1 px-3 text-base",
                          on ? "bg-primary-light font-medium text-primary-main" : "text-text-primary hover:bg-sand/60",
                        )}
                      >
                        <Icon className="size-5 shrink-0" strokeWidth={1} />
                        {t(`items.${item.key}`)}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
