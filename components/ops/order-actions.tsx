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
import {
  opsAddNote,
  opsRefundOrder,
  opsReleasePayout,
  opsTransitionOrder,
} from "@/lib/actions/ops";
import type { OrderStatus } from "@/lib/orders/status";

interface OrderActionsProps {
  orderId: string;
  transitions: OrderStatus[];
  canRelease: boolean;
  canRefund: boolean;
  sellerAmount: number;
  total: number;
}

export function OrderActions({
  orderId,
  transitions,
  canRelease,
  canRefund,
  sellerAmount,
  total,
}: OrderActionsProps) {
  const t = useTranslations("ops");
  const st = useTranslations("orders.statuses");
  const router = useRouter();
  const [note, setNote] = useState("");
  const [relist, setRelist] = useState(false);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ error?: string; success?: boolean }>) {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(t("done"));
      setNote("");
      router.refresh();
    });
  }

  const trimmedNote = note.trim() || undefined;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="ops-note">{t("note")}</Label>
        <Textarea
          id="ops-note"
          rows={2}
          maxLength={1000}
          placeholder={t("notePlaceholder")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {transitions.map((to) => (
          <Button
            key={to}
            variant="outline"
            disabled={pending}
            onClick={() =>
              run(() => opsTransitionOrder({ orderId, to, note: trimmedNote }))
            }
          >
            {t("moveTo", { status: st(to) })}
          </Button>
        ))}
        <Button
          variant="ghost"
          disabled={pending || !trimmedNote}
          onClick={() =>
            trimmedNote && run(() => opsAddNote({ orderId, note: trimmedNote }))
          }
        >
          {t("addNote")}
        </Button>
      </div>

      {canRelease && (
        <Button
          disabled={pending}
          onClick={() => {
            if (
              window.confirm(
                t("releaseConfirm", { amount: sellerAmount.toLocaleString() }),
              )
            ) {
              run(() => opsReleasePayout(orderId));
            }
          }}
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("release")}
        </Button>
      )}

      {canRefund && (
        <div className="space-y-2 rounded-1 border border-sand-line p-3">
          <div className="flex items-center gap-2">
            <Checkbox
              id="ops-relist"
              checked={relist}
              onCheckedChange={(v) => setRelist(v === true)}
            />
            <Label htmlFor="ops-relist">{t("relist")}</Label>
          </div>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => {
              if (
                window.confirm(
                  t("refundConfirm", { amount: total.toLocaleString() }),
                )
              ) {
                run(() =>
                  opsRefundOrder({ orderId, relist, note: trimmedNote }),
                );
              }
            }}
          >
            {t("refund")}
          </Button>
        </div>
      )}
    </div>
  );
}
