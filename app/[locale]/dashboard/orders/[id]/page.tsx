import { notFound, redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  CheckCircle,
  ChevronLeft,
  ExternalLink,
  FileText,
  ImageIcon,
  MessageCircle,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { getMyOrder } from "@/lib/db/order-queries";
import { getProfile } from "@/lib/db/queries";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { OrderAmounts } from "@/components/orders/order-amounts";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { CancelOrderButton } from "@/components/orders/cancel-order-button";
import { OrderDeliveryCard } from "@/components/delivery/order-delivery-card";
import { OrderRatingCard } from "@/components/ratings/order-rating-card";
import { ProblemReportCard } from "@/components/orders/problem-report-card";
import { ReceiptConfirmation } from "@/components/orders/receipt-confirmation";
import { getMyProblemReport } from "@/lib/db/problem-report-queries";
import { runPageMaintenance } from "@/lib/auctions/service";
import { isCancellable } from "@/lib/orders/status";
import { orderReference } from "@/lib/stripe";
import { getStripeStatus } from "@/lib/actions/stripe";
import { cn } from "@/lib/utils";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ purchase?: string }>;
};

const DONE = ["delivered", "completed"];
const BAD = ["payment_failed", "cancelled", "refunded", "delivery_failed", "disputed"];

function QuickAction({ href, icon: Icon, label, external }: { href: string; icon: LucideIcon; label: string; external?: boolean }) {
  const inner = (
    <>
      <span className="flex size-14 items-center justify-center rounded-full bg-primary-light text-primary-main transition-colors group-hover:bg-primary-main group-hover:text-cream">
        <Icon className="size-6" strokeWidth={1} />
      </span>
      {label}
    </>
  );
  const className = "group flex w-20 flex-col items-center gap-2 text-center text-xs text-text-primary";
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{inner}</a>
  ) : (
    <Link href={href} className={className}>{inner}</Link>
  );
}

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
  const db = await createDbClient();
  const [t, at, pt, format, sellerProfile, { data: conversation }, problemReport] = await Promise.all([
    getTranslations("orders"),
    getTranslations("account.detail"),
    getTranslations("problemReports"),
    getFormatter(),
    role === "seller" ? getProfile(user.id) : Promise.resolve(null),
    db
      .from("conversations")
      .select("id")
      .eq("listing_id", order.listing_id)
      .eq("buyer_id", order.buyer_id)
      .maybeSingle(),
    order.delivered_at || order.status === "disputed" ? getMyProblemReport(order.id) : Promise.resolve(null),
  ]);

  const payoutStatus =
    role === "seller" && sellerProfile?.stripe_account_id && !order.released_at && order.status !== "awaiting_payment"
      ? await getStripeStatus().catch(() => null)
      : null;
  const needsPayoutAccount =
    role === "seller" &&
    !order.released_at &&
    order.status !== "awaiting_payment" &&
    (!sellerProfile?.stripe_account_id || (payoutStatus !== null && "connected" in payoutStatus && !payoutStatus.payoutsEnabled));
  const image = order.listing?.images?.slice().sort((a, b) => a.order - b.order)[0];
  const lastEvent = events.at(-1);
  const statusAt = lastEvent?.created_at ?? order.created_at;
  const dot = DONE.includes(order.status) ? "bg-primary-main" : BAD.includes(order.status) ? "bg-destructive" : "bg-saffron";
  const counterpart = role === "buyer" ? order.seller?.full_name : order.buyer?.full_name;
  const money = (value: number) => `AED ${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 md:px-8">
      <Link
        href={role === "buyer" ? "/dashboard/orders" : "/dashboard/sales"}
        className="inline-flex items-center gap-1 text-sm text-primary-main hover:underline"
      >
        <ChevronLeft className="size-4 rtl:rotate-180" strokeWidth={1} />
        {at(role === "buyer" ? "backToPurchases" : "backToSales")}
      </Link>

      {purchase === "success" && role === "buyer" && (
        <div className="flex items-start gap-3 rounded-2 border border-primary-main bg-primary-light p-4">
          <CheckCircle className="size-5 shrink-0 text-primary-main" strokeWidth={1} />
          <div>
            <p className="font-medium text-text-primary">{t("purchaseSuccess")}</p>
            <p className="text-sm text-text-secondary">{t("purchaseSuccessDescription")}</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <section className="space-y-5 rounded-2 border border-sand-line bg-others-white p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-2">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={cn("size-2.5 rounded-full", dot)} aria-hidden="true" />
                  <span className="font-semibold text-text-primary">
                    {order.status === "disputed" && problemReport ? pt("badge") : t(`statuses.${order.status}`)}
                  </span>
                  <span className="text-text-secondary">
                    {format.dateTime(new Date(statusAt), { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </p>
                <h1 className="text-2xl font-bold text-text-primary">{order.listing?.title ?? t("order")}</h1>
                {counterpart && (
                  <p className="text-sm text-text-secondary">
                    {role === "buyer" ? t("seller") : t("buyer")}: {counterpart}
                  </p>
                )}
              </div>
              <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-1 bg-sand">
                {image ? (
                  <img src={image.url} alt="" className="size-full object-cover" />
                ) : (
                  <ImageIcon className="size-8 text-text-secondary" strokeWidth={1} />
                )}
              </div>
            </div>

            {role === "buyer" && order.status === "awaiting_payment" && (
              <div className="flex flex-col gap-3 rounded-1 bg-sand/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-text-primary">
                  {order.payment_due_at
                    ? t("payBefore", {
                        date: format.dateTime(new Date(order.payment_due_at), { dateStyle: "medium", timeStyle: "short" }),
                      })
                    : t("completePayment")}
                </p>
                <Link href={`/dashboard/orders/${order.id}/checkout`}>
                  <Button variant="money">{t("payNow")}</Button>
                </Link>
              </div>
            )}

            <ReceiptConfirmation order={order} role={role} />

            {needsPayoutAccount && (
              <div className="flex flex-col gap-3 rounded-1 bg-sand/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-text-primary">{t("connectToGetPaid")}</p>
                <Link href="/dashboard/stripe">
                  <Button>{t("connectCta")}</Button>
                </Link>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              {order.paid_at && (
                <QuickAction
                  href={`/dashboard/orders/${order.id}/receipt`}
                  icon={FileText}
                  label={role === "buyer" ? at("receipt") : at("statement")}
                />
              )}
              {conversation && (
                <QuickAction
                  href={`/profile/chats/${conversation.id}`}
                  icon={MessageCircle}
                  label={role === "buyer" ? at("messageSeller") : at("messageBuyer")}
                />
              )}
              {order.courier_tracking_url && (
                <QuickAction href={order.courier_tracking_url} icon={ExternalLink} label={at("track")} external />
              )}
              {order.listing && (
                <QuickAction href={`/listings/${order.listing.id}`} icon={ShoppingBag} label={t("viewProduct")} />
              )}
              {isCancellable(order.status) && <CancelOrderButton orderId={order.id} role={role} circle />}
            </div>
          </section>

          <ProblemReportCard orderId={order.id} status={order.status} report={problemReport} view={role} />

          <OrderDeliveryCard order={order} role={role} delivery={delivery} pickup={pickup} proofPhotoUrl={proofPhotoUrl} />

          <OrderRatingCard order={order} role={role} userId={user.id} />

          {role === "seller" && (
            <section className="space-y-2 rounded-2 border border-sand-line bg-others-white p-6">
              <h2 className="text-lg font-semibold text-text-primary">{t("pickupAddress")}</h2>
              {pickup ? (
                <div className="space-y-1 text-sm text-text-primary">
                  <p>{pickup.address}</p>
                  {pickup.pickup_window && (
                    <p className="text-text-secondary">
                      {t("pickupWindow")}: {pickup.pickup_window}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-text-secondary">{t("noPickup")}</p>
              )}
            </section>
          )}

          <section className="space-y-4 rounded-2 border border-sand-line bg-others-white p-6">
            <h2 className="text-lg font-semibold text-text-primary">{t("history")}</h2>
            <OrderTimeline events={events} />
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <section className="space-y-4 rounded-2 border border-sand-line bg-others-white p-6">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-text-primary">{at("operation")}</h2>
              <p className="text-sm text-text-secondary">
                {format.dateTime(new Date(order.created_at), { dateStyle: "long" })}
                {" · "}
                <span dir="ltr">{orderReference(order.id)}</span>
              </p>
            </div>
            <OrderAmounts order={order} view={role} />
          </section>

          {order.paid_at && role === "buyer" && (
            <section className="space-y-1 rounded-2 border border-sand-line bg-others-white p-5 text-sm">
              <p className="font-semibold text-text-primary">{money(order.total)}</p>
              <p className="text-text-secondary">
                {at("paidByCard", { date: format.dateTime(new Date(order.paid_at), { dateStyle: "medium" }) })}
              </p>
              <p className="pt-2 text-xs text-text-secondary">{at("statementName")}</p>
            </section>
          )}

          <p className="px-1 text-xs text-text-secondary">
            {role === "buyer"
              ? t("buyerProtection")
              : order.released_at
                ? t("payoutReleased", { date: format.dateTime(new Date(order.released_at), { dateStyle: "medium" }) })
                : order.release_after
                  ? t("payoutScheduled", {
                      date: format.dateTime(new Date(order.release_after), { dateStyle: "medium", timeStyle: "short" }),
                    })
                  : t("payoutPolicy")}
          </p>
        </aside>
      </div>
    </main>
  );
}
