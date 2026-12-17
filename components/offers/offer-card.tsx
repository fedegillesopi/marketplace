"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HandCoins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { respondToOffer, withdrawOffer } from "@/lib/actions/offers";
import { STRIKE_WINDOW_DAYS } from "@/lib/marketplace";
import { cn } from "@/lib/utils";
import type { Offer } from "@/lib/db/types";

interface OfferCardProps {
  offer: Offer;
  currentUserId: string;
  onChange: () => void;
}

export function OfferCard({ offer, currentUserId, onChange }: OfferCardProps) {
  const t = useTranslations("offers");
  const ct = useTranslations("common");
  const [pending, startTransition] = useTransition();
  const [countering, setCountering] = useState(false);
  const [counterAmount, setCounterAmount] = useState("");
  const mine = offer.proposed_by === currentUserId;
  const isBuyer = offer.buyer_id === currentUserId;
  const open = offer.status === "pending";

  function run(
    action: () => Promise<{ error?: string; code?: string; success?: boolean }>,
  ) {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        toast.error(
          result.code === "account_restricted"
            ? ct("accountRestricted", { days: STRIKE_WINDOW_DAYS })
            : result.error,
        );
        return;
      }
      setCountering(false);
      onChange();
    });
  }

  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div className="w-full max-w-[80%] space-y-3 rounded-2 border border-sand-line bg-card p-4">
        <div className="flex items-center gap-2 text-sm text-text-secondary">
          <HandCoins className="h-4 w-4 text-primary-main" strokeWidth={1} />
          {mine ? t("youOffered") : t("theyOffered")}
        </div>
        <p className="text-2xl font-bold text-text-primary">
          AED {Number(offer.amount).toLocaleString()}
        </p>
        <p className="text-xs text-text-secondary">
          {t(`statuses.${offer.status}`)}
        </p>

        {offer.status === "accepted" && offer.order_id && isBuyer && (
          <Link href={`/dashboard/orders/${offer.order_id}`}>
            <Button variant="money" className="w-full">
              {t("payNow")}
            </Button>
          </Link>
        )}

        {open && mine && (
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => run(() => withdrawOffer(offer.id))}
          >
            {t("withdraw")}
          </Button>
        )}

        {open && !mine && !countering && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={pending}
              onClick={() =>
                run(() => respondToOffer(offer.id, { action: "accept" }))
              }
            >
              {t("accept")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => setCountering(true)}
            >
              {t("counter")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() =>
                run(() => respondToOffer(offer.id, { action: "decline" }))
              }
            >
              {t("decline")}
            </Button>
          </div>
        )}

        {open && !mine && countering && (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              run(() =>
                respondToOffer(offer.id, {
                  action: "counter",
                  amount: Number(counterAmount),
                }),
              );
            }}
          >
            <Input
              type="number"
              min="1"
              step="1"
              required
              placeholder="AED"
              aria-label={t("counterAmount")}
              value={counterAmount}
              onChange={(e) => setCounterAmount(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={pending}>
              {t("send")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
