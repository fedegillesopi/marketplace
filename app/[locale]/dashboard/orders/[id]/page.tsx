import { notFound, redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { CheckCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getMyOrder } from "@/lib/db/order-queries";
import { getProfile } from "@/lib/db/queries";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrderAmounts } from "@/components/orders/order-amounts";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { CancelOrderButton } from "@/components/orders/cancel-order-button";
import { OrderDeliveryCard } from "@/components/delivery/order-delivery-card";
import { runPageMaintenance } from "@/lib/auctions/service";
import { isCancellable } from "@/lib/orders/status";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ purchase?: string }>;
};

export default async function OrderDetailPage({ params, searchParams }: Props) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const { id } = await params;
  const { purchase } = await searchParams;
  await runPageMaintenance("orders");
  const result = await getMyOrder(id);
  if (!result) notFound();

  const { order, role, events, pickup, delivery, proofPhotoUrl } = result;
  const t = await getTranslations("orders");
  const format = await getFormatter();
  const sellerProfile = role === "seller" ? await getProfile(user.id) : null;
  const needsPayoutAccount =
    role === "seller" &&
    !sellerProfile?.stripe_account_id &&
    order.status !== "awaiting_payment";
  const image = order.listing?.images
    ?.slice()
    .sort((a, b) => a.order - b.order)[0];

  return (
    <main className="container mx-auto max-w-3xl space-y-6 px-4 py-8">
      {purchase === "success" && role === "buyer" && (
        <Card className="border-primary-main bg-primary-light">
          <CardContent className="flex items-start gap-3 pt-6">
            <CheckCircle
              className="h-5 w-5 shrink-0 text-primary-main"
              strokeWidth={1}
            />
            <div>
              <p className="font-medium text-text-primary">
                {t("purchaseSuccess")}
              </p>
              <p className="text-sm text-text-secondary">
                {t("purchaseSuccessDescription")}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex items-start gap-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-1 bg-sand">
          {image && (
            <img src={image.url} alt="" className="size-full object-cover" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm text-text-secondary">
            {t("order")} #{order.id.slice(0, 8)} ·{" "}
            {t("placedOn", {
              date: format.dateTime(new Date(order.created_at), {
                dateStyle: "medium",
              }),
            })}
          </p>
          <h1 className="text-2xl font-bold text-text-primary">
            {order.listing?.title}
          </h1>
          <OrderStatusBadge status={order.status} />
        </div>
      </div>

      {role === "buyer" && order.status === "awaiting_payment" && (
        <Card className="border-saffron">
          <CardContent className="space-y-3 pt-6">
            <p className="text-sm text-text-primary">
              {order.payment_due_at
                ? t("payBefore", {
                    date: format.dateTime(new Date(order.payment_due_at), { dateStyle: "medium", timeStyle: "short" }),
                  })
                : t("completePayment")}
            </p>
            <Link href={`/dashboard/orders/${order.id}/checkout`}>
              <Button variant="money" className="w-full">
                {t("payNow")}
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {needsPayoutAccount && (
        <Card className="border-saffron">
          <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-text-primary">{t("connectToGetPaid")}</p>
            <Link href="/dashboard/stripe">
              <Button>{t("connectCta")}</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("summary")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <OrderAmounts order={order} view={role} />
            <p className="text-xs text-text-secondary">
              {role === "buyer"
                ? t("buyerProtection")
                : order.released_at
                  ? t("payoutReleased", {
                      date: format.dateTime(new Date(order.released_at), {
                        dateStyle: "medium",
                      }),
                    })
                  : order.release_after
                    ? t("payoutScheduled", {
                        date: format.dateTime(new Date(order.release_after), {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }),
                      })
                    : t("payoutPolicy")}
            </p>
            <p className="text-sm text-text-secondary">
              {role === "buyer" ? t("seller") : t("buyer")}:{" "}
              {(role === "buyer"
                ? order.seller?.full_name
                : order.buyer?.full_name) ?? "—"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("history")}</CardTitle>
          </CardHeader>
          <CardContent>
            <OrderTimeline events={events} />
          </CardContent>
        </Card>
      </div>

      <OrderDeliveryCard
        order={order}
        role={role}
        delivery={delivery}
        pickup={pickup}
        proofPhotoUrl={proofPhotoUrl}
      />

      {role === "seller" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("pickupAddress")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-text-primary">
            {pickup ? (
              <>
                <p>{pickup.address}</p>
                {pickup.pickup_window && (
                  <p className="text-text-secondary">
                    {t("pickupWindow")}: {pickup.pickup_window}
                  </p>
                )}
              </>
            ) : (
              <p className="text-text-secondary">{t("noPickup")}</p>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        {order.listing && (
          <Link href={`/listings/${order.listing.id}`} className="sm:flex-1">
            <Button variant="outline" className="w-full">
              {t("viewProduct")}
            </Button>
          </Link>
        )}
        {order.paid_at && (
          <Link href={`/dashboard/orders/${order.id}/receipt`} className="sm:flex-1">
            <Button variant="outline" className="w-full">
              {t("viewReceipt")}
            </Button>
          </Link>
        )}
        {isCancellable(order.status) && (
          <div className="sm:flex-1">
            <CancelOrderButton orderId={order.id} role={role} />
          </div>
        )}
      </div>
    </main>
  );
}
