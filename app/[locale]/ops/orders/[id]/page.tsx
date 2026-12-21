import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrderForOps } from "@/lib/db/ops-queries";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrderAmounts } from "@/components/orders/order-amounts";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { OrderActions } from "@/components/ops/order-actions";
import { DeliveryActions } from "@/components/ops/delivery-actions";
import { DriverJobPanel } from "@/components/ops/driver-job-panel";
import { ACTIVE_JOB_STATUSES, PUBLISHABLE_ORDER_STATUSES, driverPay } from "@/lib/drivers/job-rules";
import { quiqupCanRebook, quiqupConfigured, quiqupIsHandling } from "@/lib/couriers/quiqup";
import { getAdminUserId } from "@/lib/auth/admin";
import { ProblemReportCard } from "@/components/orders/problem-report-card";
import { ProblemResolution } from "@/components/ops/problem-resolution";
import { getProblemReportForOps } from "@/lib/db/problem-report-queries";
import {
  isRefundable,
  isReleasable,
  manualTransitionsFrom,
} from "@/lib/orders/status";

type Props = { params: Promise<{ id: string }> };

export default async function OpsOrderPage({ params }: Props) {
  if (!(await getAdminUserId())) notFound();
  const { id } = await params;
  const result = await getOrderForOps(id);
  if (!result) notFound();

  const { order, events, pickup, delivery, proofPhotoUrl, job, pickupPhotoUrl } = result;
  const jobActive = Boolean(job && ACTIVE_JOB_STATUSES.includes(job.status));
  const canPublishJob =
    !jobActive &&
    delivery?.method === "courier" &&
    PUBLISHABLE_ORDER_STATUSES.includes(order.status) &&
    !(order.status === "awaiting_pickup" && order.courier_pickup_at) &&
    !(order.status === "delivery_failed" && job?.status === "failed" && job.picked_up_at) &&
    !quiqupIsHandling(delivery);
  const problemReport = await getProblemReportForOps(order.id);
  const t = await getTranslations("ops");
  const ot = await getTranslations("orders");
  const lt = await getTranslations("listingForm");
  const dt = await getTranslations("delivery");
  const format = await getFormatter();

  return (
    <main className="container mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Link href="/ops">
        <Button variant="ghost" size="sm" className="gap-2">
          <ChevronLeft className="h-4 w-4" strokeWidth={1} />
          {t("backToOrders")}
        </Button>
      </Link>

      <div className="space-y-1">
        <p className="text-sm text-text-secondary">
          {ot("order")} {order.id}
        </p>
        <h1 className="text-2xl font-bold text-text-primary">
          {order.listing?.title}
        </h1>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("feeAndPayout")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <OrderAmounts order={order} view="admin" />
            {order.release_after && (
              <p className="text-sm text-text-secondary">
                {t("releaseAfter")}:{" "}
                {format.dateTime(new Date(order.release_after), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
            )}
            <p className="break-all text-xs text-text-secondary">
              {t("stripe")}: {order.stripe_payment_intent_id ?? "—"} ·{" "}
              {order.stripe_transfer_id ?? "—"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("pickup")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-text-primary">
            <p>
              {t("seller")}: {order.seller?.full_name ?? "—"}{" "}
              {order.seller?.phone && `· ${order.seller.phone}`}
            </p>
            <p>
              {t("buyer")}: {order.buyer?.full_name ?? "—"}{" "}
              {order.buyer?.phone && `· ${order.buyer.phone}`}
            </p>
            {pickup ? (
              <>
                <p>{pickup.address}</p>
                {pickup.pickup_window && (
                  <p className="text-text-secondary">{pickup.pickup_window}</p>
                )}
              </>
            ) : (
              <p className="text-text-secondary">{ot("noPickup")}</p>
            )}
            {order.listing && (
              <p className="text-text-secondary">
                {order.listing.location} ·{" "}
                {lt(`sizes.${order.listing.item_size}`)} ·{" "}
                {lt(`weights.${order.listing.weight_band}`)}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {delivery && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {t("delivery")} ·{" "}
              {delivery.method === "courier" ? dt("courier") : dt("localPickup")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-text-primary">
            {delivery.method === "courier" && (
              <div className="space-y-1">
                {delivery.area && <p>{dt(`areas.${delivery.area}`)}</p>}
                <p>{delivery.address}</p>
                {delivery.instructions && (
                  <p className="text-text-secondary">{delivery.instructions}</p>
                )}
                <p>
                  {delivery.recipient_name} ·{" "}
                  <span dir="ltr">{delivery.recipient_phone}</span>
                </p>
                {delivery.leave_at_door && <p>{dt("leaveAtDoorChosen")}</p>}
                {delivery.quote_status !== "auto" && (
                  <p className="text-text-secondary">
                    {t(`quoteStatus.${delivery.quote_status}`)}
                  </p>
                )}
                {order.courier_pickup_at && (
                  <p className="text-text-secondary">
                    {dt("courierPickupAt", {
                      date: format.dateTime(new Date(order.courier_pickup_at), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }),
                    })}
                    {delivery.courier_reference && ` · ${delivery.courier_reference}`}
                  </p>
                )}
              </div>
            )}
            {proofPhotoUrl && (
              <img
                src={proofPhotoUrl}
                alt={dt("proofPhoto")}
                className="max-h-64 rounded-2 object-cover"
              />
            )}
            <DriverJobPanel
              orderId={order.id}
              job={job}
              pickupPhotoUrl={pickupPhotoUrl}
              canPublish={canPublishJob}
              pay={driverPay(Number(order.delivery_fee))}
            />
            <DeliveryActions
              jobActive={jobActive}
              pickupScheduled={Boolean(order.courier_pickup_at)}
              orderId={order.id}
              status={order.status}
              method={delivery.method}
              quotePending={delivery.quote_status === "pending"}
              leaveAtDoor={delivery.leave_at_door}
              hasProofPhoto={Boolean(delivery.proof_photo_path)}
              quiqupEnabled={quiqupConfigured()}
              courierOrderId={delivery.courier_order_id}
              courierState={delivery.courier_state}
              quiqupRebookable={quiqupCanRebook(order.status, delivery.courier_state)}
              trackingUrl={order.courier_tracking_url}
            />
          </CardContent>
        </Card>
      )}

      {(problemReport || order.status === "disputed") && (
        <ProblemReportCard orderId={order.id} status={order.status} report={problemReport} view="admin">
          {problemReport?.status === "open" && order.status === "disputed" && (
            <ProblemResolution
              orderId={order.id}
              sellerAmount={Number(order.seller_amount)}
              total={Number(order.total)}
            />
          )}
        </ProblemReportCard>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("actions")}</CardTitle>
        </CardHeader>
        <CardContent>
          <OrderActions
            orderId={order.id}
            transitions={manualTransitionsFrom(order.status)}
            canRelease={isReleasable(order.status)}
            canRefund={isRefundable(order.status)}
            sellerAmount={Number(order.seller_amount)}
            total={Number(order.total)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{ot("history")}</CardTitle>
        </CardHeader>
        <CardContent>
          <OrderTimeline events={events} showNotes />
        </CardContent>
      </Card>
    </main>
  );
}
