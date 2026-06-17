"use client";

import { useState } from "react";
import { useRouter, usePathname } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function PriceRangeFilter() {
  const t = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [min, setMin] = useState(searchParams.get("minPrice") || "");
  const [max, setMax] = useState(searchParams.get("maxPrice") || "");

  const apply = () => {
    const params = new URLSearchParams(searchParams.toString());
    if (min) params.set("minPrice", min);
    else params.delete("minPrice");
    if (max) params.set("maxPrice", max);
    else params.delete("maxPrice");
    router.replace(`${pathname}?${params.toString()}`);
  };

  const clear = () => {
    setMin("");
    setMax("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("minPrice");
    params.delete("maxPrice");
    router.replace(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Input
        type="number"
        placeholder={t("minPrice")}
        value={min}
        onChange={(e) => setMin(e.target.value)}
        className="w-28 h-8 text-sm"
      />
      <span className="text-muted-foreground">-</span>
      <Input
        type="number"
        placeholder={t("maxPrice")}
        value={max}
        onChange={(e) => setMax(e.target.value)}
        className="w-28 h-8 text-sm"
      />
      <Button size="sm" variant="outline" onClick={apply}>
        {t("filter")}
      </Button>
      {(min || max) && (
        <Button size="sm" variant="ghost" onClick={clear}>
          {t("clear")}
        </Button>
      )}
    </div>
  );
}
