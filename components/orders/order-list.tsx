import { getFormatter, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { OrderStatusBadge } from "./order-status-badge";
import type { OrderWithDetails } from "@/lib/db/types";

interface OrderListProps {
  orders: OrderWithDetails[];
  role: "buyer" | "seller";
  hrefPrefix?: string;
}

export async function OrderList({
  orders,
  role,
  hrefPrefix = "/dashboard/orders",
}: OrderListProps) {
  const t = await getTranslations("orders");
  const format = await getFormatter();

  if (orders.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-text-secondary">
        {t("empty")}
      </p>
    );
  }

  return (
    <ul className="divide-y divide-sand-line rounded-1 border border-sand-line bg-card">
      {orders.map((order) => {
        const image = order.listing?.images
          ?.slice()
          .sort((a, b) => a.order - b.order)[0];
        const counterpart = role === "buyer" ? order.seller : order.buyer;
        const amount = role === "buyer" ? order.total : order.seller_amount;

        return (
          <li key={order.id}>
            <Link
              href={`${hrefPrefix}/${order.id}`}
              className="flex items-center gap-4 p-4 transition-colors hover:bg-muted"
            >
              <div className="size-14 shrink-0 overflow-hidden rounded-1 bg-sand">
                {image && (
                  <img
                    src={image.url}
                    alt=""
                    className="size-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-text-primary">
                  {order.listing?.title ?? t("order")}
                </p>
                <p className="text-sm text-text-secondary">
                  {role === "buyer" ? t("seller") : t("buyer")}:{" "}
                  {counterpart?.full_name ?? "—"} ·{" "}
                  {t("placedOn", {
                    date: format.dateTime(new Date(order.created_at), {
                      dateStyle: "medium",
                    }),
                  })}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="font-semibold text-text-primary">
                  AED {Number(amount).toLocaleString()}
                </span>
                <OrderStatusBadge status={order.status} />
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
