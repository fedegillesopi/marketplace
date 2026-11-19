"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createCheckoutSession } from "@/lib/actions/stripe";
import { ShoppingCart, Loader2 } from "lucide-react";

export function BuyNowButton({ listingId }: { listingId: string }) {
  const t = useTranslations("stripe");
  const ot = useTranslations("orders");
  const [loading, setLoading] = useState(false);

  async function handleBuy() {
    setLoading(true);

    const result = await createCheckoutSession(listingId);
    if ("error" in result && result.error) {
      toast.error(result.error);
      setLoading(false);
      return;
    }

    if ("url" in result && result.url) {
      window.location.assign(result.url);
    } else {
      setLoading(false);
    }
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
