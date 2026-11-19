"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { confirmHandover } from "@/lib/actions/delivery";

export function HandoverCodeForm({ orderId }: { orderId: string }) {
  const t = useTranslations("delivery");
  const router = useRouter();
  const [code, setCode] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await confirmHandover(orderId, code);
      if ("error" in result && result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(t("handoverConfirmed"));
      setCode("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <Label htmlFor="handover-code">{t("enterBuyerCode")}</Label>
      <div className="flex gap-2">
        <Input
          id="handover-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          dir="ltr"
          maxLength={6}
          pattern="[0-9]{6}"
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className="max-w-40 tracking-widest"
        />
        <Button type="submit" disabled={pending || code.length !== 6}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("confirmHandover")}
        </Button>
      </div>
      <p className="text-xs text-text-secondary">{t("enterBuyerCodeHint")}</p>
    </form>
  );
}
