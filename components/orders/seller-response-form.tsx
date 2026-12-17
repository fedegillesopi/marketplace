"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { respondToProblemReport } from "@/lib/actions/problem-reports";
import { SELLER_RESPONSE_MAX } from "@/lib/orders/problem-reports";

export function SellerResponseForm({ orderId }: { orderId: string }) {
  const t = useTranslations("problemReports");
  const router = useRouter();
  const [response, setResponse] = useState("");
  const [pending, startTransition] = useTransition();
  const trimmed = response.trim();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!trimmed) return;
    startTransition(async () => {
      const result = await respondToProblemReport({ orderId, response: trimmed });
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success(t("responded"));
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <Label htmlFor="seller-response">{t("respondLabel")}</Label>
      <Textarea
        id="seller-response"
        rows={3}
        maxLength={SELLER_RESPONSE_MAX}
        placeholder={t("respondPlaceholder")}
        value={response}
        onChange={(e) => setResponse(e.target.value)}
      />
      <Button type="submit" disabled={pending || !trimmed}>
        {pending && <Loader2 className="size-4 animate-spin" />}
        {t("respondSubmit")}
      </Button>
    </form>
  );
}
