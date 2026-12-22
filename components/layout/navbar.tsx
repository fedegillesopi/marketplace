"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter, usePathname } from "@/i18n/navigation";
import { Logo } from "@/components/brand/logo";
import { createClient } from "@/lib/supabase/client";
import { Search, ChevronDown, Plus, LogOut, LayoutDashboard, Menu, X, CircleUser, Heart, Bell, MessageCircle } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { User } from "@supabase/supabase-js";

const categories = [
  { key: "electronics", slug: "electronics" },
  { key: "vehicles", slug: "vehicles" },
  { key: "property", slug: "property" },
  { key: "fashion", slug: "fashion" },
  { key: "home_garden", slug: "home-garden" },
  { key: "jobs", slug: "jobs" },
  { key: "services", slug: "services" },
  { key: "community", slug: "community" },
];

const MARKETING_LINKS = [
  { href: "/how-it-works", key: "howItWorks" },
  { href: "/features", key: "features" },
  { href: "/categories", key: "categories" },
  { href: "/faq", key: "faq" },
  { href: "/about", key: "about" },
] as const;

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const ct = useTranslations("common");
  const mt = useTranslations("marketing.nav");
  const at = useTranslations("account.nav.items");
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();

  const isCompletingSignup = pathname.includes("/auth/complete-signup");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      if (data.user) {
        import("@/lib/actions/chat").then(({ fetchUnreadCount }) =>
          fetchUnreadCount().then(setUnreadCount),
        );
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        import("@/lib/actions/chat").then(({ fetchUnreadCount }) =>
          fetchUnreadCount().then(setUnreadCount),
        );
      } else {
        setUnreadCount(0);
      }
    });

    const interval = setInterval(async () => {
      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser();
      if (currentUser) {
        const { fetchUnreadCount } = await import("@/lib/actions/chat");
        setUnreadCount(await fetchUnreadCount());
      }
    }, 30000);

    return () => {
      subscription.unsubscribe();
      clearInterval(interval);
    };
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  const handleSell = () => {
    if (user) {
      router.push("/dashboard/new");
    } else {
      router.push("/auth/login");
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-primary-main print:hidden">
      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-3 items-center px-2 py-4 md:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" aria-label="UAE Resell">
            <Logo tone="dark" />
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="hidden items-center gap-1 text-sm text-others-white hover:text-sand transition-colors md:flex"
              >
                All Categories
                <ChevronDown className="h-3 w-3" strokeWidth={1} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="rounded-none">
              <DropdownMenuItem asChild>
                <Link href="/listings" className="cursor-pointer">
                  All Categories
                </Link>
              </DropdownMenuItem>
              {categories.map((cat) => (
                <DropdownMenuItem key={cat.key} asChild>
                  <Link
                    href={`/listings?category=${cat.slug}`}
                    className="cursor-pointer"
                  >
                    {ct(`categories.${cat.key}`)}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            type="button"
            onClick={handleSell}
            className="hidden text-sm text-others-white hover:text-sand transition-colors md:block"
          >
            Sell
          </button>

          <Link
            href="/how-it-works"
            className="hidden whitespace-nowrap text-sm text-others-white hover:text-sand transition-colors 2xl:block"
          >
            {mt("howItWorks")}
          </Link>
        </div>

        <div className="flex justify-center">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-text-secondary" />
            <input
              type="text"
              placeholder="Search..."
              className="w-full rounded-full border border-transparent bg-cream py-2 pl-10 pr-4 text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-sand"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <div className="hidden items-center gap-6 md:flex">
            {user && !isCompletingSignup ? (
              <div className="flex items-center gap-5">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="flex items-center gap-2 text-others-white hover:text-sand transition-colors"
                    >
                      <CircleUser className="h-5 w-5" strokeWidth={1} />
                      <span className="max-w-[100px] truncate text-sm">
                        {user.user_metadata?.full_name || "User"}
                      </span>
                      <ChevronDown className="h-3 w-3" strokeWidth={1} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="rounded-none w-[200px]">
                    <DropdownMenuItem onClick={() => router.push("/profile")}>
                      {at("home")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/orders")}>
                      {at("purchases")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/sales")}>
                      {at("sales")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard")}>
                      {at("listings")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/new")}>
                      {at("newListing")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleLogout}>
                      <LogOut className="h-4 w-4" strokeWidth={1} />
                      Logout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Link
                  href="/favourites"
                  className="flex items-center gap-1 text-others-white hover:text-sand transition-colors"
                >
                  <Heart className="h-5 w-5" strokeWidth={1} />
                </Link>
                <button
                  type="button"
                  className="flex items-center gap-1 text-others-white hover:text-sand transition-colors"
                >
                  <Bell className="h-5 w-5" strokeWidth={1} />
                </button>
                <Link
                  href="/profile/chats"
                  className="flex items-center gap-1 text-others-white hover:text-sand transition-colors relative"
                >
                  <MessageCircle className="h-5 w-5" strokeWidth={1} />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center w-4 h-4 text-[10px] rounded-full bg-cream text-primary-dark">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Link>
              </div>
            ) : (
              <>
                <Link href="/auth/signup" className="text-sm text-others-white hover:text-sand transition-colors duration-200">
                  {ct("signup")}
                </Link>
                <Link href="/auth/login" className="text-sm text-others-white hover:text-sand transition-colors duration-200">
                  {ct("login")}
                </Link>
              </>
            )}
          </div>

          <button
            className="flex size-8 items-center justify-center text-others-white md:hidden"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" strokeWidth={1} />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-50 flex bg-primary-main md:hidden">
          <div className="relative flex w-full flex-col">
            <button
              className="absolute right-2 top-2 flex size-8 items-center justify-center text-others-white"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
            >
              <X className="h-5 w-5" strokeWidth={1} />
            </button>
            <nav className="flex flex-col pt-16">
              {MARKETING_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="font-heading px-4 py-2 text-base font-light text-others-white no-underline hover:text-sand"
                  onClick={() => setMenuOpen(false)}
                >
                  {mt(item.key)}
                </Link>
              ))}
              <div className="border-t border-others-grey-50/20 mx-4 my-2" />
              {user && !isCompletingSignup ? (
                <>
                  <div className="flex items-center gap-6 px-4 py-3">
                    <Link
                      href="/favourites"
                      className="text-others-white hover:text-sand transition-colors"
                      onClick={() => setMenuOpen(false)}
                    >
                      <Heart className="h-5 w-5" strokeWidth={1} />
                    </Link>
                    <button
                      type="button"
                      className="text-others-white hover:text-sand transition-colors"
                    >
                      <Bell className="h-5 w-5" strokeWidth={1} />
                    </button>
                    <Link
                      href="/profile/chats"
                      className="text-others-white hover:text-sand transition-colors"
                      onClick={() => setMenuOpen(false)}
                    >
                      <MessageCircle className="h-5 w-5" strokeWidth={1} />
                    </Link>
                  </div>

                  <div className="border-t border-others-grey-50/20 mx-4 my-2" />

                  <Link
                    href="/profile"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-sand"
                    onClick={() => setMenuOpen(false)}
                  >
                    <span className="flex items-center gap-2">
                      <CircleUser className="h-4 w-4" strokeWidth={1} />
                      {at("home")}
                    </span>
                  </Link>

                  <Link
                    href="/dashboard"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-sand"
                    onClick={() => setMenuOpen(false)}
                  >
                    <span className="flex items-center gap-2">
                      <LayoutDashboard className="h-4 w-4" strokeWidth={1} />
                      {at("listings")}
                    </span>
                  </Link>

                  <Link
                    href="/dashboard/new"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-sand"
                    onClick={() => setMenuOpen(false)}
                  >
                    <span className="flex items-center gap-2">
                      <Plus className="h-4 w-4" strokeWidth={1} />
                      {at("newListing")}
                    </span>
                  </Link>

                  <button
                    onClick={() => {
                      handleLogout();
                      setMenuOpen(false);
                    }}
                    className="font-heading px-4 py-3 text-base font-light text-others-white text-left hover:text-sand"
                  >
                    <span className="flex items-center gap-2">
                      <LogOut className="h-4 w-4" strokeWidth={1} />
                      {ct("logout")}
                    </span>
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/auth/login"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-sand"
                    onClick={() => setMenuOpen(false)}
                  >
                    {ct("login")}
                  </Link>
                  <Link
                    href="/auth/signup"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-sand"
                    onClick={() => setMenuOpen(false)}
                  >
                    {ct("signup")}
                  </Link>
                </>
              )}
              <div className="border-t border-others-grey-50/20 mx-4 my-2" />
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
