"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { payOrder } from "@/lib/actions/stripe";

export function PayOrderButton({ orderId }: { orderId: string }) {
  const t = useTranslations("orders");
  const [pending, setPending] = useState(false);

  async function handlePay() {
    setPending(true);
    const result = await payOrder(orderId);
    if ("error" in result && result.error) {
      toast.error(result.error);
      setPending(false);
      return;
    }
    if ("url" in result && result.url) window.location.assign(result.url);
  }

  return (
    <Button
      variant="money"
      className="w-full"
      onClick={handlePay}
      disabled={pending}
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {t("payNow")}
    </Button>
  );
}
