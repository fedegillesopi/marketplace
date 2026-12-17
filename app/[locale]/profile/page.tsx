import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import {
  Banknote,
  ClipboardList,
  MessageCircle,
  Package,
  PlusCircle,
  ShoppingBag,
  Store,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/db/queries";
import { getAdminUserId } from "@/lib/auth/admin";
import { Link } from "@/i18n/navigation";

type Card = { href: string; key: string; icon: LucideIcon; alert?: boolean };

export default async function AccountHomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const [profile, adminId, t] = await Promise.all([
    getProfile(user.id),
    getAdminUserId(),
    getTranslations("account"),
  ]);

  const cards: Card[] = [
    { href: "/profile/details", key: "details", icon: UserRound },
    { href: "/dashboard/orders", key: "purchases", icon: ShoppingBag },
    { href: "/profile/chats", key: "messages", icon: MessageCircle },
    { href: "/dashboard", key: "listings", icon: Store },
    { href: "/dashboard/new", key: "newListing", icon: PlusCircle },
    { href: "/dashboard/sales", key: "sales", icon: Package },
    { href: "/dashboard/stripe", key: "payouts", icon: Banknote, alert: !profile?.stripe_account_id },
    ...(adminId ? [{ href: "/ops", key: "operations", icon: ClipboardList }] : []),
  ];

  const profileName = profile?.full_name && profile.full_name !== user.email ? profile.full_name : null;
  const name = profileName || (user.user_metadata?.full_name as string | undefined) || user.email || "";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 md:px-8">
      <section className="flex items-center gap-5">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-light text-2xl font-semibold text-primary-main">
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} alt="" className="size-full object-cover" />
          ) : (
            initials
          )}
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold text-text-primary">{name}</h1>
          <p className="truncate text-text-secondary">{user.email}</p>
        </div>
      </section>

      {!profile?.stripe_account_id && (
        <div className="flex flex-col gap-3 rounded-2 border border-sand-line bg-others-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-text-primary">{t("home.payoutBanner")}</p>
          <Link
            href="/dashboard/stripe"
            className="w-fit rounded-1 bg-primary-main px-4 py-2 text-sm font-medium text-cream hover:bg-primary-dark"
          >
            {t("home.payoutCta")}
          </Link>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ href, key, icon: Icon, alert }) => (
          <Link
            key={href}
            href={href}
            className="group flex flex-col gap-4 rounded-2 border border-sand-line bg-others-white p-5 transition-shadow hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <span className="flex size-10 items-center justify-center rounded-1 bg-primary-light text-primary-main">
                <Icon className="size-5" strokeWidth={1} />
              </span>
              {alert && <span className="size-2.5 rounded-full bg-saffron" aria-label={t("home.needsAttention")} />}
            </div>
            <div className="space-y-1">
              <h2 className="font-semibold text-text-primary">{t(`nav.items.${key}`)}</h2>
              <p className="text-sm text-text-secondary">{t(`home.cards.${key}`)}</p>
            </div>
          </Link>
        ))}
      </section>
    </main>
  );
}
