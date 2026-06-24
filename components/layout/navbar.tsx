"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { LocaleSwitcher } from "./locale-switcher";
import { CurrencySwitcher } from "@/components/currency/currency-switcher";
import { createClient } from "@/lib/supabase/client";
import { Plus, LogOut, LayoutDashboard } from "lucide-react";
import type { User } from "@supabase/supabase-js";

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const t = useTranslations("navigation");
  const ct = useTranslations("common");
  const router = useRouter();
  const supabase = createClient();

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
    <header className="sticky top-0 z-50 w-full bg-text-primary">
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
          <div className="hidden items-center gap-3 md:flex">
            <LocaleSwitcher />
            <CurrencySwitcher />
            {user ? (
              <>
                <Link href="/dashboard/new">
                  <Button
                    variant="default"
                    size="sm"
                    className="gap-2 bg-primary-main text-text-primary hover:bg-primary-main/90"
                  >
                    <Plus className="h-4 w-4" />
                    {ct("createListing")}
                  </Button>
                </Link>
                <Link href="/dashboard">
                  <Button variant="ghost" size="icon" className="text-others-white hover:text-primary-main">
                    <LayoutDashboard className="h-5 w-5" />
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleLogout}
                  className="text-others-white hover:text-primary-main"
                >
                  <LogOut className="h-5 w-5" />
                </Button>
              </>
            ) : (
              <>
                <Link href="/auth/login">
                  <Button variant="ghost" className="text-others-white hover:text-primary-main">
                    {ct("login")}
                  </Button>
                </Link>
                <Link href="/auth/signup">
                  <Button className="bg-primary-main text-text-primary hover:bg-primary-main/90">
                    {ct("signup")}
                  </Button>
                </Link>
              </>
            )}
          </div>

          <button
            className="flex size-8 items-center justify-center text-others-white md:hidden"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M3 18h18v-2H3zm0-5h18v-2H3zm0-7v2h18V6z" />
            </svg>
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
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
              </svg>
            </button>
            <nav className="flex flex-col pt-16">
              <div className="border-t border-others-grey-50/20 mx-4 my-2" />
              {user ? (
                <>
                  <Link
                    href="/dashboard/new"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-primary-main"
                    onClick={() => setMenuOpen(false)}
                  >
                    {ct("createListing")}
                  </Link>
                  <Link
                    href="/dashboard"
                    className="font-heading px-4 py-3 text-base font-light text-others-white no-underline hover:text-primary-main"
                    onClick={() => setMenuOpen(false)}
                  >
                    {ct("dashboard")}
                  </Link>
                  <button
                    onClick={() => {
                      handleLogout();
                      setMenuOpen(false);
                    }}
                    className="font-heading px-4 py-3 text-base font-light text-others-white text-left hover:text-primary-main"
                  >
                    {ct("logout")}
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
                <LocaleSwitcher />
                <CurrencySwitcher />
              </div>
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
