"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  opsBookQuiqup,
  opsMarkDelivered,
  opsScheduleCourierPickup,
  opsSetDeliveryQuote,
  opsSetProofPhoto,
} from "@/lib/actions/ops";
import type { OrderStatus } from "@/lib/orders/status";

type Props = {
  orderId: string;
  jobActive: boolean;
  pickupScheduled: boolean;
  status: OrderStatus;
  method: "courier" | "local_pickup";
  quotePending: boolean;
  leaveAtDoor: boolean;
  hasProofPhoto: boolean;
  quiqupEnabled: boolean;
  courierOrderId: string | null;
  courierState: string | null;
  quiqupRebookable: boolean;
  trackingUrl: string | null;
};

const SCHEDULABLE: OrderStatus[] = ["paid", "awaiting_pickup", "delivery_failed"];
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function DeliveryActions({
  orderId,
  jobActive,
  pickupScheduled,
  status,
  method,
  quotePending,
  leaveAtDoor,
  hasProofPhoto,
  quiqupEnabled,
  courierOrderId,
  courierState,
  quiqupRebookable,
  trackingUrl,
}: Props) {
  const t = useTranslations("ops");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fee, setFee] = useState("");
  const [pickupAt, setPickupAt] = useState("");
  const [reference, setReference] = useState("");
  const [code, setCode] = useState("");

  function run(action: () => Promise<{ error?: string; success?: boolean }>) {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(t("done"));
      router.refresh();
    });
  }

  async function uploadPhoto(file: File) {
    if (!PHOTO_TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast.error(t("photoInvalid"));
      return;
    }
    const ext = file.type.split("/")[1];
    const path = `${orderId}/${Date.now()}.${ext}`;
    const { error } = await createClient()
      .storage.from("delivery-proofs")
      .upload(path, file, { upsert: false });
    if (error) {
      toast.error(error.message);
      return;
    }
    run(() => opsSetProofPhoto({ orderId, path }));
  }

  if (method === "local_pickup") {
    return <p className="text-sm text-text-secondary">{t("localPickupOps")}</p>;
  }

  return (
    <div className="space-y-5">
      {quotePending && status === "awaiting_payment" && (
        <div className="space-y-2">
          <Label htmlFor="ops-quote">{t("deliveryQuote")}</Label>
          <div className="flex gap-2">
            <Input
              id="ops-quote"
              type="number"
              min={0}
              step="0.01"
              dir="ltr"
              className="max-w-40"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
            <Button
              disabled={pending || fee === "" || Number(fee) < 0}
              onClick={() => run(() => opsSetDeliveryQuote({ orderId, fee: Number(fee) }))}
            >
              {t("sendQuote")}
            </Button>
          </div>
        </div>
      )}

      {courierOrderId && (
        <div className="space-y-1 rounded-1 bg-primary-light p-3 text-sm text-text-primary">
          <p className="font-medium">{t("quiqupBooked", { id: courierOrderId })}</p>
          {courierState && <p className="text-text-secondary">{t("quiqupState", { state: courierState })}</p>}
          {trackingUrl && (
            <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="text-primary-main underline">
              {t("trackShipment")}
            </a>
          )}
        </div>
      )}
      {quiqupEnabled &&
        !jobActive &&
        (status === "paid" || status === "delivery_failed" || (status === "awaiting_pickup" && !pickupScheduled)) &&
        (!courierOrderId || quiqupRebookable) && (
          <div className="space-y-2">
            <Button disabled={pending} onClick={() => run(() => opsBookQuiqup(orderId))}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {courierOrderId ? t("rebookQuiqup") : t("bookQuiqup")}
            </Button>
            <p className="text-xs text-text-secondary">{t("bookQuiqupHint")}</p>
          </div>
        )}

      {!courierOrderId && !jobActive && SCHEDULABLE.includes(status) && (
        <div className="space-y-2">
          <Label htmlFor="ops-pickup-at">{t("schedulePickup")}</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="ops-pickup-at"
              type="datetime-local"
              dir="ltr"
              value={pickupAt}
              onChange={(e) => setPickupAt(e.target.value)}
            />
            <Input
              placeholder={t("courierReference")}
              maxLength={200}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
            <Button
              disabled={pending || !pickupAt}
              onClick={() =>
                run(() =>
                  opsScheduleCourierPickup({
                    orderId,
                    pickupAt: new Date(pickupAt).toISOString(),
                    reference: reference || undefined,
                  }),
                )
              }
            >
              {t("schedule")}
            </Button>
          </div>
        </div>
      )}

      {leaveAtDoor && !["delivered", "completed"].includes(status) && status !== "awaiting_payment" && (
        <div className="space-y-2">
          <Label htmlFor="ops-photo">
            {hasProofPhoto ? t("replacePhoto") : t("uploadPhoto")}
          </Label>
          <Input
            id="ops-photo"
            type="file"
            accept={PHOTO_TYPES.join(",")}
            disabled={pending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadPhoto(file);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {status === "out_for_delivery" && (
        <div className="space-y-2">
          <Label htmlFor="ops-code">{t("markDelivered")}</Label>
          <div className="flex gap-2">
            <Input
              id="ops-code"
              inputMode="numeric"
              dir="ltr"
              maxLength={6}
              placeholder={t("buyerCode")}
              className="max-w-40 tracking-widest"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
            <Button
              disabled={pending || (code.length !== 6 && !(leaveAtDoor && hasProofPhoto))}
              onClick={() => run(() => opsMarkDelivered({ orderId, code: code || undefined }))}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("confirmDelivered")}
            </Button>
          </div>
          <p className="text-xs text-text-secondary">
            {leaveAtDoor ? t("markDeliveredHintDoor") : t("markDeliveredHint")}
          </p>
        </div>
      )}
    </div>
  );
}
