"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { startBuyNow } from "@/lib/actions/delivery";
import { STRIKE_WINDOW_DAYS } from "@/lib/marketplace";
import { ShoppingCart, Loader2 } from "lucide-react";

export function BuyNowButton({ listingId }: { listingId: string }) {
  const t = useTranslations("stripe");
  const ot = useTranslations("orders");
  const ct = useTranslations("common");
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleBuy() {
    setLoading(true);
    const result = await startBuyNow(listingId);
    if ("error" in result) {
      toast.error(
        "code" in result && result.code === "account_restricted"
          ? ct("accountRestricted", { days: STRIKE_WINDOW_DAYS })
          : result.error,
      );
      setLoading(false);
      return;
    }
    router.push(`/dashboard/orders/${result.orderId}/checkout`);
  }

  return (
    <div className="space-y-2">
      <Button variant="money" onClick={handleBuy} disabled={loading} className="w-full">
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ShoppingCart className="h-4 w-4" strokeWidth={1} />
        )}
        {loading ? t("buying") : t("buyNow")}
      </Button>
      <p className="text-center text-xs text-text-secondary">{ot("buyerProtection")}</p>
    </div>
  );
}
