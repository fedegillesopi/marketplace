"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cancelOrder } from "@/lib/actions/orders";
import { useRouter } from "@/i18n/navigation";

export function CancelOrderButton({
  orderId,
  role,
}: {
  orderId: string;
  role: "buyer" | "seller";
}) {
  const t = useTranslations("orders");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleCancel() {
    const message =
      role === "buyer" ? t("cancelConfirmBuyer") : t("cancelConfirmSeller");
    if (!window.confirm(message)) return;

    setPending(true);
    const result = await cancelOrder(orderId);
    setPending(false);

    if ("error" in result && result.error) {
      toast.error(result.error);
      return;
    }
    toast.success(t("cancelled"));
    router.refresh();
  }

  return (
    <Button
      variant="outline"
      onClick={handleCancel}
      disabled={pending}
      className="w-full"
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {t("cancel")}
    </Button>
  );
}
