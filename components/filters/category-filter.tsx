"use client";

import { useRouter, usePathname } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Category } from "@/lib/db/types";

type Props = {
  categories: Category[];
  current?: string;
};

export function CategoryFilter({ categories, current }: Props) {
  const t = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const setCategory = (slug: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (slug) {
      params.set("category", slug);
    } else {
      params.delete("category");
    }
    router.replace(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <button
        onClick={() => setCategory(null)}
        className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
          !current
            ? "bg-primary text-primary-foreground border-primary"
            : "bg-background hover:bg-accent"
        }`}
      >
        {t("allCategories")}
      </button>
      {categories.map((cat) => (
        <button
          key={cat.id}
          onClick={() =>
            setCategory(current === cat.id ? null : cat.id)
          }
          className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
            current === cat.id
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-background hover:bg-accent"
          }`}
        >
          {cat.name}
        </button>
      ))}
    </div>
  );
}
