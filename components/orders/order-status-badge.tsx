import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/lib/orders/status";

const VARIANTS: Record<
  OrderStatus,
  "success" | "warning" | "destructive" | "secondary"
> = {
  awaiting_payment: "secondary",
  paid: "warning",
  awaiting_pickup: "warning",
  picked_up: "warning",
  out_for_delivery: "warning",
  delivered: "success",
  completed: "success",
  payment_failed: "secondary",
  cancelled: "secondary",
  delivery_failed: "destructive",
  disputed: "destructive",
  refunded: "secondary",
};

export async function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const t = await getTranslations("orders.statuses");
  return <Badge variant={VARIANTS[status]}>{t(status)}</Badge>;
}
