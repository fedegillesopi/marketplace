"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Languages } from "lucide-react";

export function LocaleSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();
  const searchParams = useSearchParams();

  const toggleLocale = () => {
    const next = locale === "en" ? "ar" : "en";
    router.replace(`${pathname}?${searchParams.toString()}`, { locale: next });
  };

  return (
    <Button variant="ghost" size="sm" onClick={toggleLocale} className="gap-2">
      <Languages className="h-4 w-4 text-white" />
      <span className="text-white">{locale === "en" ? "EN" : "AR"}</span>
    </Button>
  );
}
