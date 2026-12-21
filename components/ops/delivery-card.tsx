import { getFormatter, getTranslations } from "next-intl/server";
import { AlertTriangle, ArrowRight, DoorOpen, Package } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { orderReference } from "@/lib/stripe";
import type { OpsDelivery } from "@/lib/db/ops-queries";

const PROVIDER_VARIANT = {
  quiqup: "success",
  manual: "secondary",
  driver: "default",
} as const;

export async function DeliveryCard({ item }: { item: OpsDelivery }) {
  const t = await getTranslations("ops.portal");
  const dt = await getTranslations("delivery");
  const lt = await getTranslations("listingForm");
  const format = await getFormatter();
  const provider = item.courier_provider;
  const since = item.lane === "delivered" ? item.delivered_at : item.paid_at;

  return (
    <Link
      href={`/ops/orders/${item.id}`}
      className="group flex flex-col gap-3 rounded-1 border border-sand-line bg-others-white p-3 transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-text-secondary" dir="ltr">{orderReference(item.id)}</p>
          <p className="truncate text-sm font-semibold text-text-primary">{item.listing?.title ?? "—"}</p>
        </div>
        {item.late && (
          <Badge variant="destructive" className="shrink-0 gap-1">
            <AlertTriangle className="size-3" strokeWidth={1} />
            {item.lane === "scheduled" ? t("pickupOverdue") : t("late")}
          </Badge>
        )}
      </div>

      <div className="flex items-center gap-2 text-xs text-text-primary">
        <span className="truncate">{item.listing?.location || t("unknownArea")}</span>
        <ArrowRight className="size-3 shrink-0 text-text-secondary rtl:rotate-180" strokeWidth={1} />
        <span className="truncate">
          {item.delivery_area ? dt(`areas.${item.delivery_area}`) : t("unknownArea")}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {item.job?.status === "open" ? (
          <Badge variant="warning">{t("onBoard")}</Badge>
        ) : provider && item.lane !== "needs_courier" ? (
          <Badge variant={PROVIDER_VARIANT[provider]}>{t(`providers.${provider}`)}</Badge>
        ) : (
          <Badge variant="warning">{t("unassigned")}</Badge>
        )}
        {item.job?.driver && (
          <Badge variant="secondary" className="font-normal">{item.job.driver.full_name}</Badge>
        )}
        {item.delivery?.courier_state && (
          <Badge variant="secondary" className="font-normal">{item.delivery.courier_state.replaceAll("_", " ")}</Badge>
        )}
        {item.listing && (
          <span className="flex items-center gap-1 text-xs text-text-secondary">
            <Package className="size-3" strokeWidth={1} />
            {lt(`sizes.${item.listing.item_size}`)}
          </span>
        )}
        {item.delivery?.leave_at_door && (
          <span className="flex items-center gap-1 text-xs text-text-secondary">
            <DoorOpen className="size-3" strokeWidth={1} />
            {t("leaveAtDoor")}
          </span>
        )}
      </div>

      <p className="text-xs text-text-secondary">
        {item.lane === "scheduled" && item.courier_pickup_at
          ? t("pickupAt", {
              date: format.dateTime(new Date(item.courier_pickup_at), { dateStyle: "medium", timeStyle: "short" }),
            })
          : since
            ? t(item.lane === "delivered" ? "deliveredAgo" : "paidAgo", {
                time: format.relativeTime(new Date(since)),
              })
            : null}
      </p>
    </Link>
  );
}
