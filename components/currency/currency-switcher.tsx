"use client";

import { useTranslations } from "next-intl";

export function CurrencySwitcher() {
  const t = useTranslations("common");

  return (
    <button
      type="button"
      className="font-heading text-base font-light text-others-white transition-all duration-200 hover:text-primary-main"
      disabled
      title={t("comingSoon")}
    >
      AED
    </button>
  );
}
