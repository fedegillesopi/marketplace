import { getFormatter, getTranslations } from "next-intl/server";
import { ImageIcon } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { orderReference } from "@/lib/stripe";
import type { OrderWithDetails } from "@/lib/db/types";
import { getReportedOrderIds } from "@/lib/db/problem-report-queries";

export async function OrderRows({
  orders,
  role,
}: {
  orders: OrderWithDetails[];
  role: "buyer" | "seller";
}) {
  const t = await getTranslations("account.orders");
  const format = await getFormatter();
  const reported = await getReportedOrderIds(
    orders.filter((order) => order.status === "disputed").map((order) => order.id),
  );

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2 border border-dashed border-sand-line bg-others-white px-6 py-16 text-center">
        <p className="text-lg font-semibold text-text-primary">{t(role === "buyer" ? "emptyBuyer" : "emptySeller")}</p>
        <p className="max-w-md text-sm text-text-secondary">{t(role === "buyer" ? "emptyBuyerHint" : "emptySellerHint")}</p>
        <Link href={role === "buyer" ? "/listings" : "/dashboard/new"}>
          <Button>{t(role === "buyer" ? "browse" : "sell")}</Button>
        </Link>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-sand-line overflow-hidden rounded-2 border border-sand-line bg-others-white">
      {orders.map((order) => {
        const image = order.listing?.images?.slice().sort((a, b) => a.order - b.order)[0];
        const amount = role === "buyer" ? order.total : order.seller_amount;
        const counterpart = role === "buyer" ? order.seller?.full_name : order.buyer?.full_name;
        const needsPayment = role === "buyer" && order.status === "awaiting_payment";
        return (
          <li key={order.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-1 bg-sand">
                {image ? (
                  <img src={image.url} alt="" className="size-full object-cover" />
                ) : (
                  <ImageIcon className="size-6 text-text-secondary" strokeWidth={1} />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <OrderStatusBadge status={order.status} problemReported={reported.has(order.id)} />
                <p className="truncate font-medium text-text-primary">{order.listing?.title ?? t("item")}</p>
                <p className="text-sm text-text-secondary">
                  {t(role === "buyer" ? "boughtOn" : "soldOn", {
                    date: format.dateTime(new Date(order.created_at), { dateStyle: "medium" }),
                  })}
                  {" · "}
                  <span className="tabular-nums" dir="ltr">
                    AED {Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </span>
                  {counterpart && ` · ${t(role === "buyer" ? "seller" : "buyer", { name: counterpart })}`}
                </p>
                <p className="text-xs text-text-secondary" dir="ltr">{orderReference(order.id)}</p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2 sm:flex-col sm:items-stretch lg:flex-row">
              {needsPayment ? (
                <Link href={`/dashboard/orders/${order.id}/checkout`}>
                  <Button variant="money" size="sm" className="w-full">{t("payNow")}</Button>
                </Link>
              ) : order.listing ? (
                <Link href={`/listings/${order.listing.id}`}>
                  <Button variant="ghost" size="sm" className="w-full text-primary-main">{t("viewProduct")}</Button>
                </Link>
              ) : null}
              <Link href={role === "seller" ? `/dashboard/orders/${order.id}?from=sales` : `/dashboard/orders/${order.id}`}>
                <Button variant="secondary" size="sm" className="w-full bg-primary-light text-primary-main hover:bg-primary-light/80">
                  {t("viewDetails")}
                </Button>
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
