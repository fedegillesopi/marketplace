"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link, useRouter, usePathname } from "@/i18n/navigation";
import { LocaleSwitcher } from "./locale-switcher";
import { CurrencySwitcher } from "@/components/currency/currency-switcher";
import { createClient } from "@/lib/supabase/client";
import { Plus, LogOut, LayoutDashboard, Menu, X, CircleUser, Heart, Bell, ShoppingCart, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { User } from "@supabase/supabase-js";

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const ct = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();

  const isCompletingSignup = pathname.includes("/auth/complete-signup");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-text-primary py-2">
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-2 py-2 md:px-6">
        <Link href="/">
          <Image
            src="/brand/IsoLogotype-White-Color.png"
            alt="Off Plan International"
            width={180}
            height={45}
            className="h-[30px] w-auto"
            priority
          />
        </Link>

        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-6 md:flex">
            {user && !isCompletingSignup ? (
              <div className="flex items-center gap-5">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="flex items-center gap-2 text-others-white hover:text-primary-main transition-colors"
                    >
                      <CircleUser className="h-5 w-5" strokeWidth={1} />
                      <span className="max-w-[100px] truncate text-sm">
                        {user.user_metadata?.full_name || "User"}
                      </span>
                      <ChevronDown className="h-3 w-3" strokeWidth={1} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="rounded-none w-[200px]">
                    <DropdownMenuItem onClick={() => router.push("/dashboard")}>
                      Dashboard
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/new")}>
                      Publish your AD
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
                  className="flex items-center gap-1 text-others-white hover:text-primary-main transition-colors"
                >
                  <Heart className="h-5 w-5" strokeWidth={1} />
                </Link>
                <button
                  type="button"
                  className="flex items-center gap-1 text-others-white hover:text-primary-main transition-colors"
                >
                  <Bell className="h-5 w-5" strokeWidth={1} />
                </button>
                <button
                  type="button"
                  className="flex items-center gap-1 text-others-white hover:text-primary-main transition-colors"
                >
                  <ShoppingCart className="h-5 w-5" strokeWidth={1} />
                </button>
              </div>
            ) : (
              <>
                <Link href="/auth/signup" className="text-sm text-others-white hover:text-primary-main transition-colors duration-200">
                  {ct("signup")}
                </Link>
                <Link href="/auth/login" className="text-sm text-others-white hover:text-primary-main transition-colors duration-200">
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
        <div className="fixed inset-0 z-50 flex bg-text-primary md:hidden">
          <div className="relative flex w-full flex-col">
            <button
              className="absolute right-2 top-2 flex size-8 items-center justify-center text-others-white"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
            >
              <X className="h-5 w-5" strokeWidth={1} />
            </button>
            <nav className="flex flex-col pt-16">
              <div className="border-t border-others-grey-50/20 mx-4 my-2" />
              {user && !isCompletingSignup ? (
                <>
                  <div className="flex items-center gap-6 px-4 py-3">
                    <Link
                      href="/favourites"
                      className="text-others-white hover:text-primary-main transition-colors"
                      onClick={() => setMenuOpen(false)}
                    >
                      <Heart className="h-5 w-5" strokeWidth={1} />
                    </Link>
                    <button
                      type="button"
                      className="text-others-white hover:text-primary-main transition-colors"
                    >
                      <Bell className="h-5 w-5" strokeWidth={1} />
                    </button>
                    <button
                      type="button"
                      className="text-others-white hover:text-primary-main transition-colors"
                    >
                      <ShoppingCart className="h-5 w-5" strokeWidth={1} />
                    </button>
                  </div>

                  <div className="border-t border-others-grey-50/20 mx-4 my-2" />

                  <Link
                    href="/dashboard"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-primary-main"
                    onClick={() => setMenuOpen(false)}
                  >
                    <span className="flex items-center gap-2">
                      <LayoutDashboard className="h-4 w-4" strokeWidth={1} />
                      {ct("dashboard")}
                    </span>
                  </Link>

                  <Link
                    href="/dashboard/new"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-primary-main"
                    onClick={() => setMenuOpen(false)}
                  >
                    <span className="flex items-center gap-2">
                      <Plus className="h-4 w-4" strokeWidth={1} />
                      Publish your AD
                    </span>
                  </Link>

                  <button
                    onClick={() => {
                      handleLogout();
                      setMenuOpen(false);
                    }}
                    className="font-heading px-4 py-3 text-base font-light text-others-white text-left hover:text-primary-main"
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
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-primary-main"
                    onClick={() => setMenuOpen(false)}
                  >
                    {ct("login")}
                  </Link>
                  <Link
                    href="/auth/signup"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-primary-main"
                    onClick={() => setMenuOpen(false)}
                  >
                    {ct("signup")}
                  </Link>
                </>
              )}
              <div className="border-t border-others-grey-50/20 mx-4 my-2" />
              <div className="flex items-center gap-4 px-4 py-3">
                <CurrencySwitcher />
                <LocaleSwitcher />
              </div>
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
