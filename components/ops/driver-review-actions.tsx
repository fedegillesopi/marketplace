"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { opsReviewDriver } from "@/lib/actions/drivers";
import { DRIVER_REVIEW_TRANSITIONS, type DriverStatus } from "@/lib/drivers/rules";

type Target = Parameters<typeof opsReviewDriver>[0]["to"];

export function DriverReviewActions({
  driverId,
  status,
  submittedAt,
  canApprove,
}: {
  driverId: string;
  status: DriverStatus;
  submittedAt: string | null;
  canApprove: boolean;
}) {
  const t = useTranslations("ops.drivers");
  const et = useTranslations("drivers.errors");
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<Target | null>(null);
  const targets = DRIVER_REVIEW_TRANSITIONS[status] as readonly Target[];
  if (targets.length === 0) return <p className="text-sm text-text-secondary">{t("noActions")}</p>;

  async function review(to: Target) {
    if (!window.confirm(t(`confirm.${to}`))) return;
    setPending(to);
    try {
      const result = await opsReviewDriver({ driverId, to, submittedAt, note });
      if ("error" in result) {
        toast.error(et(result.error));
        return;
      }
      toast.success(t("updated"));
      setNote("");
      router.refresh();
    } catch {
      toast.error(et("generic"));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="driver-review-note">{t("note")}</Label>
        <Textarea
          id="driver-review-note"
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <p className="text-xs text-text-secondary">{t("noteHint")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {targets.map((to) => (
          <Button
            key={to}
            variant={to === "approved" ? "default" : to === "removed" ? "destructive" : "outline"}
            disabled={pending !== null || (to === "approved" ? !canApprove : !note.trim())}
            onClick={() => review(to)}
          >
            {pending === to && <Loader2 className="animate-spin" strokeWidth={1} />}
            {t(`actions.${to}`)}
          </Button>
        ))}
      </div>
    </div>
  );
}
