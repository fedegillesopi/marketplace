import { getTranslations } from "next-intl/server";
import type { Order } from "@/lib/db/types";

function Row({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div
      className={
        strong
          ? "flex justify-between font-semibold text-text-primary"
          : "flex justify-between text-sm text-text-secondary"
      }
    >
      <span>{label}</span>
      <span>
        AED{" "}
        {Number(value).toLocaleString(undefined, { minimumFractionDigits: 2 })}
      </span>
    </div>
  );
}

export async function OrderAmounts({
  order,
  view,
}: {
  order: Order;
  view: "buyer" | "seller" | "admin";
}) {
  const t = await getTranslations("orders");
  const rate = Math.round(Number(order.fee_rate) * 100);

  return (
    <div className="space-y-2">
      <Row label={t("itemPrice")} value={order.item_price} />
      {view !== "seller" && (
        <Row label={t("delivery")} value={order.delivery_fee} />
      )}
      {view !== "seller" && (
        <Row label={t("total")} value={order.total} strong={view === "buyer"} />
      )}
      {view !== "buyer" && (
        <Row label={t("platformFee", { rate })} value={-order.platform_fee} />
      )}
      {view !== "buyer" && (
        <Row
          label={view === "admin" ? t("sellerPayout") : t("youReceive")}
          value={order.seller_amount}
          strong
        />
      )}
    </div>
  );
}
