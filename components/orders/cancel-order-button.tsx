"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cancelOrder } from "@/lib/actions/orders";
import { useRouter } from "@/i18n/navigation";

export function CancelOrderButton({
  orderId,
  role,
  circle = false,
}: {
  orderId: string;
  role: "buyer" | "seller";
  circle?: boolean;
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

  if (circle) {
    return (
      <button
        type="button"
        onClick={handleCancel}
        disabled={pending}
        className="flex w-20 flex-col items-center gap-2 text-center text-xs text-text-primary disabled:opacity-50"
      >
        <span className="flex size-14 items-center justify-center rounded-full bg-sand/70 text-text-primary transition-colors hover:bg-sand">
          {pending ? <Loader2 className="size-5 animate-spin" /> : <XCircle className="size-6" strokeWidth={1} />}
        </span>
        {t("cancel")}
      </button>
    );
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
