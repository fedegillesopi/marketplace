"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Gavel, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { placeBid } from "@/lib/actions/auctions";
import {
  AUCTION_EXTEND_MINUTES,
  STRIKE_WINDOW_DAYS,
  bidIncrement,
} from "@/lib/marketplace";
import type { Auction, AuctionPosition } from "@/lib/db/types";
import { TimeLeft } from "./time-left";

interface AuctionPanelProps {
  auction: Auction;
  position: AuctionPosition | null;
  listingId: string;
  mode: "bidder" | "owner" | "guest";
}

export function AuctionPanel({
  auction,
  position,
  listingId,
  mode,
}: AuctionPanelProps) {
  const t = useTranslations("auction");
  const ct = useTranslations("common");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const currentPrice = Number(auction.current_price);
  const minimum =
    auction.bid_count === 0
      ? Number(auction.starting_price)
      : currentPrice + bidIncrement(currentPrice);
  const [amount, setAmount] = useState(String(minimum));
  const live = auction.status === "live";

  useEffect(() => {
    setAmount(String(minimum));
  }, [minimum]);

  const refresh = useCallback(() => router.refresh(), [router]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`auction:${auction.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "auctions",
          filter: `id=eq.${auction.id}`,
        },
        refresh,
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [auction.id, refresh]);

  function submit() {
    startTransition(async () => {
      const result = await placeBid({
        auctionId: auction.id,
        listingId,
        maxAmount: Number(amount),
      });
      if ("error" in result && result.error) {
        if ("code" in result && result.code === "account_restricted") {
          toast.error(ct("accountRestricted", { days: STRIKE_WINDOW_DAYS }));
        } else if (result.error === "bid_too_low" && "minimum" in result) {
          toast.error(
            t("bidTooLow", { amount: Number(result.minimum).toLocaleString() }),
          );
        } else {
          toast.error(result.error);
        }
        return;
      }
      toast.success(
        "leading" in result && result.leading
          ? t("youAreLeading")
          : t("outbidByMax"),
      );
      if ("extended" in result && result.extended) {
        toast.info(t("extended", { minutes: AUCTION_EXTEND_MINUTES }));
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-4 rounded-2 border border-sand-line bg-card p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-text-secondary">
            {auction.bid_count === 0 ? t("startingBid") : t("currentBid")}
          </p>
          <p className="text-3xl font-bold text-text-primary">
            AED {currentPrice.toLocaleString()}
          </p>
          <p className="text-sm text-text-secondary">
            {t("bids", { count: auction.bid_count })}
            {auction.has_reserve &&
              ` · ${auction.reserve_met ? t("reserveMet") : t("reserveNotMet")}`}
          </p>
        </div>
        <div className="text-end text-sm font-medium text-text-primary">
          <Gavel
            className="ms-auto mb-1 h-5 w-5 text-primary-main"
            strokeWidth={1}
          />
          {live ? (
            <TimeLeft endsAt={auction.ends_at} onEnd={refresh} />
          ) : (
            t("ended")
          )}
        </div>
      </div>

      {position?.has_bid && live && (
        <p
          className={
            position.leading
              ? "rounded-1 bg-primary-light px-3 py-2 text-sm text-primary-dark"
              : "rounded-1 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          }
        >
          {position.leading
            ? t("leadingWithMax", {
                amount: Number(position.my_max).toLocaleString(),
              })
            : t("outbid")}
        </p>
      )}

      {!live && (
        <p className="rounded-1 bg-muted px-3 py-2 text-sm text-text-secondary">
          {position?.won
            ? t("youWon")
            : t(`results.${auction.result ?? "cancelled"}`)}
        </p>
      )}

      {live && mode === "bidder" && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label
            htmlFor="max-bid"
            className="text-sm font-medium text-text-primary"
          >
            {t("yourMaxBid")}
          </label>
          <div className="flex gap-2">
            <Input
              id="max-bid"
              type="number"
              inputMode="decimal"
              min={minimum}
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <Button type="submit" variant="money" disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("placeBid")}
            </Button>
          </div>
          <p className="text-xs text-text-secondary">
            {t("minimumBid", { amount: minimum.toLocaleString() })}{" "}
            {t("proxyHint")}{" "}
            {t("antiSnipingHint", { minutes: AUCTION_EXTEND_MINUTES })}
          </p>
        </form>
      )}

      {live && mode === "guest" && (
        <Link href="/auth/login">
          <Button variant="money" className="w-full">
            {t("logInToBid")}
          </Button>
        </Link>
      )}

      {mode === "owner" && (
        <p className="text-xs text-text-secondary">{t("ownerHint")}</p>
      )}
    </div>
  );
}
