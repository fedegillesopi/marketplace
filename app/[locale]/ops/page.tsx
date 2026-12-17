import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getAdminUserId } from "@/lib/auth/admin";
import { Link } from "@/i18n/navigation";
import { listOrdersForOps, listPendingQuotes } from "@/lib/db/ops-queries";
import { OrderList } from "@/components/orders/order-list";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/orders/status";
import { cn } from "@/lib/utils";

type Props = { searchParams: Promise<{ status?: string }> };

export default async function OpsPage({ searchParams }: Props) {
  if (!(await getAdminUserId())) notFound();
  const { status } = await searchParams;
  const current = ORDER_STATUSES.includes(status as OrderStatus)
    ? (status as OrderStatus)
    : undefined;
  const t = await getTranslations("ops");
  const st = await getTranslations("orders.statuses");
  const [orders, pendingQuotes] = await Promise.all([
    listOrdersForOps(current),
    current ? Promise.resolve([]) : listPendingQuotes(),
  ]);

  return (
    <main className="container mx-auto space-y-6 px-4 py-8">
      <h1 className="text-2xl font-bold text-text-primary">
        {t("title")} · {t("orders")}
      </h1>

      <nav className="flex flex-wrap gap-2">
        <Link
          href="/ops"
          className={cn(
            "rounded-full px-3 py-1 text-sm",
            !current
              ? "bg-primary-dark text-cream"
              : "bg-muted text-text-secondary hover:bg-accent",
          )}
        >
          {t("allStatuses")}
        </Link>
        {ORDER_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/ops?status=${s}`}
            className={cn(
              "rounded-full px-3 py-1 text-sm",
              current === s
                ? "bg-primary-dark text-cream"
                : "bg-muted text-text-secondary hover:bg-accent",
            )}
          >
            {st(s)}
          </Link>
        ))}
      </nav>

      {pendingQuotes.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-text-primary">
            {t("pendingQuotes")}
          </h2>
          <OrderList orders={pendingQuotes} role="buyer" hrefPrefix="/ops/orders" />
        </section>
      )}

      <OrderList orders={orders} role="buyer" hrefPrefix="/ops/orders" />
    </main>
  );
}
