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

export async function OrderStatusBadge({
  status,
  problemReported = false,
}: {
  status: OrderStatus;
  problemReported?: boolean;
}) {
  const t = await getTranslations("orders.statuses");
  const pt = await getTranslations("problemReports");
  return (
    <Badge variant={VARIANTS[status]}>
      {status === "disputed" && problemReported ? pt("badge") : t(status)}
    </Badge>
  );
}
