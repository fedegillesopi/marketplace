"use client";

import { useTranslations } from "next-intl";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  const t = useTranslations("receipt");
  return (
    <Button variant="outline" className="gap-2 print:hidden" onClick={() => window.print()}>
      <Printer className="size-4" strokeWidth={1} />
      {t("print")}
    </Button>
  );
}
