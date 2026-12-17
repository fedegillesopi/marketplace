"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { makeOffer } from "@/lib/actions/offers";
import { STRIKE_WINDOW_DAYS } from "@/lib/marketplace";

interface OfferComposerProps {
  conversationId: string;
  listingPrice: number;
  onSent: () => void;
  onCancel: () => void;
}

export function OfferComposer({
  conversationId,
  listingPrice,
  onSent,
  onCancel,
}: OfferComposerProps) {
  const t = useTranslations("offers");
  const ct = useTranslations("common");
  const [amount, setAmount] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-2 border-t border-sand-line bg-primary-light p-4"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await makeOffer(conversationId, Number(amount));
          if ("error" in result && result.error) {
            toast.error(
              "code" in result && result.code === "account_restricted"
                ? ct("accountRestricted", { days: STRIKE_WINDOW_DAYS })
                : result.error,
            );
            return;
          }
          setAmount("");
          onSent();
        });
      }}
    >
      <label
        htmlFor="offer-amount"
        className="text-sm font-medium text-text-primary"
      >
        {t("yourOffer", { price: listingPrice.toLocaleString() })}
      </label>
      <div className="flex gap-2">
        <Input
          id="offer-amount"
          type="number"
          min="1"
          max={listingPrice - 1}
          step="1"
          required
          placeholder="AED"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Button type="submit" disabled={pending}>
          {t("send")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
      <p className="text-xs text-text-secondary">{t("offerHint")}</p>
    </form>
  );
}
