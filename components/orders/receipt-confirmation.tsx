import { getFormatter, getTranslations } from "next-intl/server";
import { ConfirmReceiptButton } from "./confirm-receipt-button";
import { ProblemReportForm } from "./problem-report-form";
import { canReportProblem } from "@/lib/orders/problem-reports";
import type { Order } from "@/lib/db/types";

type Props = {
  order: Pick<Order, "id" | "status" | "release_after" | "released_at" | "buyer_confirmed_at">;
  role: "buyer" | "seller";
};

export async function ReceiptConfirmation({ order, role }: Props) {
  if (order.status !== "delivered") return null;
  const t = await getTranslations("problemReports");
  const format = await getFormatter();
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });

  if (order.buyer_confirmed_at) {
    return (
      <p className="rounded-1 bg-primary-light p-4 text-sm text-text-primary">
        {role === "buyer"
          ? t("confirmedOn", { date: date(order.buyer_confirmed_at) })
          : t("buyerConfirmed", { date: date(order.buyer_confirmed_at) })}
      </p>
    );
  }
  if (role !== "buyer" || order.released_at) return null;

  const canReport = canReportProblem(order);

  return (
    <div className="space-y-4 rounded-1 bg-sand/50 p-4">
      <div className="space-y-1">
        <p className="font-medium text-text-primary">{t("receivedTitle")}</p>
        <p className="text-sm text-text-secondary">{t("receivedDescription")}</p>
        {canReport && order.release_after && (
          <p className="text-sm text-text-secondary">{t("reportDeadline", { date: date(order.release_after) })}</p>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <ConfirmReceiptButton orderId={order.id} />
      </div>
      {canReport && <ProblemReportForm orderId={order.id} />}
    </div>
  );
}
