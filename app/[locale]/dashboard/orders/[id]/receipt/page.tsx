import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Link, redirect } from "@/i18n/navigation";
import { getMyOrder } from "@/lib/db/order-queries";
import { orderReference } from "@/lib/stripe";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { PrintButton } from "@/components/orders/print-button";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const t = await getTranslations("receipt");
  return { title: `${t("title")} ${orderReference(id)} - UAE Resell` };
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between gap-4 py-3 font-semibold text-text-primary" : "flex justify-between gap-4 py-3 text-text-primary"}>
      <span>{label}</span>
      <span className="tabular-nums" dir="ltr">{value}</span>
    </div>
  );
}

export default async function ReceiptPage({ params }: Props) {
  const { id } = await params;
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return redirect({ href: "/auth/login", locale });

  const result = await getMyOrder(id);
  if (!result) notFound();
  const { order, role, delivery } = result;
  if (!order.paid_at) return redirect({ href: `/dashboard/orders/${order.id}`, locale });

  const t = await getTranslations("receipt");
  const dt = await getTranslations("delivery");
  const format = await getFormatter();
  const money = (value: number) =>
    `AED ${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "long" });
  const isBuyer = role === "buyer";
  const rate = Math.round(Number(order.fee_rate) * 100);
  const reference = orderReference(order.id);

  const deliveryLabel =
    order.delivery_method === "local_pickup"
      ? dt("localPickup")
      : order.delivery_area
        ? `${dt("courier")} · ${dt(`areas.${order.delivery_area}`)}`
        : dt("courier");

  return (
    <main className="container mx-auto max-w-3xl space-y-6 px-4 py-8 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/dashboard/orders/${order.id}`}>
          <Button variant="ghost" size="sm" className="gap-2">
            <ChevronLeft className="size-4 rtl:rotate-180" strokeWidth={1} />
            {t("backToOrder")}
          </Button>
        </Link>
        <PrintButton />
      </div>

      <article className="space-y-8 rounded-2 border border-sand-line bg-others-white p-6 md:p-10 print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-sand-line pb-6">
          <div className="space-y-2">
            <Logo />
            <p className="text-sm text-text-secondary">{t("issuer")}</p>
          </div>
          <div className="space-y-1 text-end">
            <h1 className="text-2xl font-bold text-text-primary">
              {isBuyer ? t("title") : t("sellerTitle")}
            </h1>
            <p className="text-sm text-text-secondary" dir="ltr">{reference}</p>
            <p className="text-sm text-text-secondary">
              {t("issuedOn", { date: date(order.paid_at) })}
            </p>
          </div>
        </header>

        <section className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
              {isBuyer ? t("billedTo") : t("paidTo")}
            </p>
            <p className="font-medium text-text-primary">
              {(isBuyer ? order.buyer?.full_name : order.seller?.full_name) ?? "—"}
            </p>
            {user.email && <p className="text-sm text-text-secondary">{user.email}</p>}
          </div>
          <div className="space-y-1 sm:text-end">
            <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
              {t("status")}
            </p>
            <OrderStatusBadge status={order.status} />
          </div>
        </section>

        <section className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            {t("item")}
          </p>
          <p className="text-lg font-semibold text-text-primary">{order.listing?.title ?? t("item")}</p>
          <p className="text-sm text-text-secondary">
            {isBuyer
              ? t("soldBy", { name: order.seller?.full_name ?? "—" })
              : t("boughtBy", { name: order.buyer?.full_name ?? "—" })}
            {order.delivery_method && ` · ${deliveryLabel}`}
          </p>
        </section>

        <section className="divide-y divide-sand-line border-y border-sand-line">
          {isBuyer ? (
            <>
              <Row label={t("itemPrice")} value={money(order.item_price)} />
              <Row
                label={t("delivery")}
                value={Number(order.delivery_fee) > 0 ? money(order.delivery_fee) : t("free")}
              />
              <Row label={t("totalPaid")} value={money(order.total)} strong />
            </>
          ) : (
            <>
              <Row label={t("itemPrice")} value={money(order.item_price)} />
              <Row label={t("platformFee", { rate })} value={`- ${money(order.platform_fee)}`} />
              <Row label={t("youReceive")} value={money(order.seller_amount)} strong />
            </>
          )}
        </section>

        <section className="grid gap-4 text-sm sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
              {isBuyer ? t("payment") : t("payout")}
            </p>
            {isBuyer ? (
              <p className="text-text-primary">{t("paidByCard", { date: date(order.paid_at) })}</p>
            ) : order.released_at ? (
              <p className="text-text-primary">{t("payoutReleased", { date: date(order.released_at) })}</p>
            ) : order.release_after ? (
              <p className="text-text-primary">{t("payoutScheduled", { date: date(order.release_after) })}</p>
            ) : (
              <p className="text-text-primary">{t("payoutPending")}</p>
            )}
            {order.status === "refunded" && (
              <p className="text-text-secondary">{t("refunded")}</p>
            )}
          </div>
          {isBuyer && delivery?.method === "courier" && delivery.address && (
            <div className="space-y-1 sm:text-end">
              <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
                {t("deliverTo")}
              </p>
              <p className="text-text-primary">{delivery.address}</p>
            </div>
          )}
        </section>

        <footer className="space-y-1 border-t border-sand-line pt-6 text-xs text-text-secondary">
          <p>{isBuyer ? t("buyerNote") : t("sellerNote")}</p>
          <p>{t("notTaxInvoice")}</p>
        </footer>
      </article>
    </main>
  );
}
