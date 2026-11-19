"use client";

import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2, MapPin, Store, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";
import { saveDeliveryAndPay } from "@/lib/actions/delivery";
import {
  DUBAI_AREAS,
  LEAVE_AT_DOOR_MAX_AED,
  quoteDelivery,
  roundMoney,
} from "@/lib/marketplace";
import { cn } from "@/lib/utils";
import type {
  DeliveryMethod,
  DubaiArea,
  ItemSize,
  OrderDelivery,
} from "@/lib/db/types";

type Props = {
  orderId: string;
  itemPrice: number;
  itemSize: ItemSize;
  weightBand: string;
  allowsLocalPickup: boolean;
  leaveAtDoorAllowed: boolean;
  currentDeliveryFee: number;
  initial: OrderDelivery | null;
};

function formatAed(value: number) {
  return `AED ${value.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
}

export function DeliveryForm({
  orderId,
  itemPrice,
  itemSize,
  weightBand,
  allowsLocalPickup,
  leaveAtDoorAllowed,
  currentDeliveryFee,
  initial,
}: Props) {
  const t = useTranslations("delivery");
  const at = useTranslations("delivery.areas");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [method, setMethod] = useState<DeliveryMethod>(
    initial?.method === "local_pickup" && allowsLocalPickup ? "local_pickup" : "courier",
  );
  const [area, setArea] = useState<DubaiArea | "">(
    (initial?.area as DubaiArea | null) ?? "",
  );
  const [address, setAddress] = useState(initial?.address ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [recipientName, setRecipientName] = useState(initial?.recipient_name ?? "");
  const [recipientPhone, setRecipientPhone] = useState(initial?.recipient_phone ?? "");
  const [leaveAtDoor, setLeaveAtDoor] = useState(
    Boolean(initial?.leave_at_door) && leaveAtDoorAllowed,
  );

  const quote = useMemo(
    () => quoteDelivery({ method, area: area || null, itemSize, weightBand }),
    [method, area, itemSize, weightBand],
  );

  const alreadyQuoted =
    quote.kind === "manual" &&
    initial?.quote_status === "quoted" &&
    initial.method === method &&
    initial.area === (area || null) &&
    initial.address === address.trim();
  const awaitingQuote =
    quote.kind === "manual" &&
    initial?.quote_status === "pending" &&
    initial.method === method &&
    initial.area === (area || null) &&
    initial.address === address.trim();

  const deliveryFee =
    quote.kind === "flat" ? quote.fee : alreadyQuoted ? currentDeliveryFee : null;
  const total = deliveryFee === null ? null : roundMoney(itemPrice + deliveryFee);
  const needsQuote = quote.kind === "manual" && !alreadyQuoted;

  const courierReady =
    area !== "" &&
    address.trim().length >= 5 &&
    recipientName.trim().length >= 2 &&
    recipientPhone.trim().length >= 7;
  const canSubmit = method === "local_pickup" || courierReady;

  function submit() {
    startTransition(async () => {
      const result = await saveDeliveryAndPay(
        orderId,
        method === "local_pickup"
          ? { method }
          : {
              method,
              area: area as DubaiArea,
              address,
              instructions: instructions || undefined,
              recipientName,
              recipientPhone,
              leaveAtDoor,
            },
      );
      if ("error" in result && result.error) {
        toast.error(result.error);
        return;
      }
      if ("pendingQuote" in result) {
        toast.success(t("quoteRequested"));
        router.refresh();
        return;
      }
      if ("url" in result && result.url) window.location.assign(result.url);
    });
  }

  const options: { value: DeliveryMethod; icon: typeof Truck; title: string; hint: string }[] = [
    { value: "courier", icon: Truck, title: t("courier"), hint: t("courierHint") },
    ...(allowsLocalPickup
      ? [
          {
            value: "local_pickup" as const,
            icon: Store,
            title: t("localPickup"),
            hint: t("localPickupHint"),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("method")}>
        {options.map((option) => {
          const Icon = option.icon;
          const selected = method === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setMethod(option.value)}
              className={cn(
                "flex items-start gap-3 rounded-2 border p-4 text-start transition-colors",
                selected
                  ? "border-primary-main bg-primary-light"
                  : "border-sand-line bg-background hover:bg-accent",
              )}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary-main" strokeWidth={1} />
              <span className="space-y-1">
                <span className="block font-medium text-text-primary">{option.title}</span>
                <span className="block text-sm text-text-secondary">{option.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      {method === "courier" ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="delivery-area">{t("area")}</Label>
            <Select value={area} onValueChange={(value) => setArea(value as DubaiArea)}>
              <SelectTrigger id="delivery-area">
                <SelectValue placeholder={t("areaPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {DUBAI_AREAS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {at(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-text-secondary">{t("dubaiOnly")}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="delivery-address">{t("address")}</Label>
            <Input
              id="delivery-address"
              autoComplete="street-address"
              maxLength={300}
              placeholder={t("addressPlaceholder")}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="delivery-instructions">{t("instructions")}</Label>
            <Textarea
              id="delivery-instructions"
              rows={2}
              maxLength={300}
              placeholder={t("instructionsPlaceholder")}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="delivery-name">{t("recipientName")}</Label>
              <Input
                id="delivery-name"
                autoComplete="name"
                maxLength={100}
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="delivery-phone">{t("recipientPhone")}</Label>
              <Input
                id="delivery-phone"
                type="tel"
                autoComplete="tel"
                dir="ltr"
                maxLength={20}
                placeholder="+971 50 123 4567"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
              />
            </div>
          </div>

          {leaveAtDoorAllowed ? (
            <div className="flex items-start gap-2">
              <Checkbox
                id="delivery-leave"
                checked={leaveAtDoor}
                onCheckedChange={(checked) => setLeaveAtDoor(checked === true)}
              />
              <div className="space-y-1">
                <Label htmlFor="delivery-leave">{t("leaveAtDoor")}</Label>
                <p className="text-xs text-text-secondary">{t("leaveAtDoorHint")}</p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-text-secondary">
              {t("leaveAtDoorUnavailable", { max: LEAVE_AT_DOOR_MAX_AED })}
            </p>
          )}
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2 bg-sand p-4 text-sm text-text-primary">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary-main" strokeWidth={1} />
          <p>{t("localPickupDetails")}</p>
        </div>
      )}

      <div className="space-y-2 rounded-2 border border-sand-line p-4">
        <div className="flex justify-between text-sm text-text-secondary">
          <span>{t("itemPrice")}</span>
          <span>{formatAed(itemPrice)}</span>
        </div>
        <div className="flex justify-between text-sm text-text-secondary">
          <span>{t("deliveryFee")}</span>
          <span>
            {quote.kind === "free"
              ? t("free")
              : deliveryFee !== null
                ? formatAed(deliveryFee)
                : t("toBeQuoted")}
          </span>
        </div>
        <div className="flex justify-between font-semibold text-text-primary">
          <span>{t("total")}</span>
          <span>{total !== null ? formatAed(total) : "—"}</span>
        </div>
        {needsQuote && (
          <p className="pt-1 text-xs text-text-secondary">
            {awaitingQuote ? t("quotePending") : t("manualQuoteHint")}
          </p>
        )}
      </div>

      <Button
        variant={needsQuote ? "default" : "money"}
        className="w-full"
        disabled={pending || !canSubmit || (needsQuote && awaitingQuote)}
        onClick={submit}
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        {needsQuote
          ? awaitingQuote
            ? t("waitingForQuote")
            : t("requestQuote")
          : t("payTotal", { total: formatAed(total ?? itemPrice) })}
      </Button>
    </div>
  );
}
