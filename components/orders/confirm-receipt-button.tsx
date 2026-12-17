"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { confirmReceipt } from "@/lib/actions/problem-reports";

export function ConfirmReceiptButton({ orderId }: { orderId: string }) {
  const t = useTranslations("problemReports");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleClick() {
    if (!window.confirm(t("receivedConfirm"))) return;
    startTransition(async () => {
      const result = await confirmReceipt(orderId);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success(t("receivedDone"));
      router.refresh();
    });
  }

  return (
    <Button onClick={handleClick} disabled={pending}>
      {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle className="size-4" strokeWidth={1} />}
      {t("receivedButton")}
    </Button>
  );
}
