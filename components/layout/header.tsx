"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { LocaleSwitcher } from "./locale-switcher";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "@/i18n/navigation";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Plus, LogOut, LayoutDashboard } from "lucide-react";

export function Header() {
  const t = useTranslations("common");
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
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
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-bold text-xl">
          {t("appName")}
        </Link>

        <nav className="flex items-center gap-4">
          <LocaleSwitcher />

          {user ? (
            <>
              <Link href="/dashboard/new">
                <Button variant="default" size="sm" className="gap-2">
                  <Plus className="h-4 w-4" />
                  {t("createListing")}
                </Button>
              </Link>
              <Link href="/dashboard">
                <Button variant="ghost" size="icon">
                  <LayoutDashboard className="h-5 w-5" />
                </Button>
              </Link>
              <Button variant="ghost" size="icon" onClick={handleLogout}>
                <LogOut className="h-5 w-5" />
              </Button>
            </>
          ) : (
            <>
              <Link href="/auth/login">
                <Button variant="ghost">{t("login")}</Button>
              </Link>
              <Link href="/auth/signup">
                <Button>{t("signup")}</Button>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
