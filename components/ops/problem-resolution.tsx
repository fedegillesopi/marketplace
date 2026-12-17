"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { opsResolveProblemReport } from "@/lib/actions/problem-reports";

type Props = {
  orderId: string;
  sellerAmount: number;
  total: number;
};

export function ProblemResolution({ orderId, sellerAmount, total }: Props) {
  const t = useTranslations("problemReports.ops");
  const router = useRouter();
  const [note, setNote] = useState("");
  const [relist, setRelist] = useState(false);
  const [pending, startTransition] = useTransition();

  function resolve(outcome: "release" | "refund") {
    const message =
      outcome === "release"
        ? t("releaseConfirm", { amount: sellerAmount.toLocaleString() })
        : t("refundConfirm", { amount: total.toLocaleString() });
    if (!window.confirm(message)) return;
    startTransition(async () => {
      const result = await opsResolveProblemReport({
        orderId,
        outcome,
        note: note.trim() || undefined,
        relist: outcome === "refund" ? relist : undefined,
      });
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success(t("done"));
      setNote("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4 border-t border-sand-line pt-4">
      <div className="space-y-2">
        <Label htmlFor="resolution-note">{t("resolutionNote")}</Label>
        <Textarea
          id="resolution-note"
          rows={2}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="resolution-relist" checked={relist} onCheckedChange={(v) => setRelist(v === true)} />
        <Label htmlFor="resolution-relist">{t("relist")}</Label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => resolve("release")}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          {t("release")}
        </Button>
        <Button variant="destructive" disabled={pending} onClick={() => resolve("refund")}>
          {t("refund")}
        </Button>
      </div>
    </div>
  );
}
