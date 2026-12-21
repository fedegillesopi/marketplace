import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import { AccountPage } from "@/components/account/account-page";
import { DriverStatusBadge } from "@/components/drivers/driver-status-badge";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { getAdminUserId } from "@/lib/auth/admin";
import { listDriversForOps } from "@/lib/db/driver-queries";
import {
  DOCUMENT_EXPIRY_WARNING_DAYS,
  DRIVER_STATUSES,
  dubaiToday,
  type DriverStatus,
} from "@/lib/drivers/rules";
import { cn } from "@/lib/utils";

const TABS = DRIVER_STATUSES.filter((status) => status !== "draft");

type Props = { searchParams: Promise<{ status?: string }> };

export default async function OpsDriversPage({ searchParams }: Props) {
  if (!(await getAdminUserId())) notFound();
  const { status } = await searchParams;
  const current = TABS.find((tab) => tab === (status as DriverStatus));
  const [t, st, ft, format, drivers] = await Promise.all([
    getTranslations("ops.drivers"),
    getTranslations("drivers.statuses"),
    getTranslations("drivers.form"),
    getFormatter(),
    listDriversForOps(current),
  ]);
  const today = dubaiToday();
  const soon = dubaiToday(DOCUMENT_EXPIRY_WARNING_DAYS);

  return (
    <AccountPage title={t("title")} subtitle={t("subtitle")}>
      <nav className="flex flex-wrap gap-2" aria-label={t("title")}>
        {[undefined, ...TABS].map((tab) => (
          <Link
            key={tab ?? "all"}
            href={tab ? `/ops/drivers?status=${tab}` : "/ops/drivers"}
            aria-current={current === tab ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1 text-sm",
              current === tab ? "bg-primary-dark text-cream" : "bg-muted text-text-secondary hover:bg-accent",
            )}
          >
            {tab ? st(tab) : t("all")}
          </Link>
        ))}
      </nav>

      {drivers.length === 0 ? (
        <p className="rounded-2 border border-sand-line bg-others-white p-8 text-center text-text-secondary">
          {t("empty")}
        </p>
      ) : (
        <ul className="divide-y divide-sand-line overflow-hidden rounded-2 border border-sand-line bg-others-white">
          {drivers.map((driver) => {
            const dates = driver.documents.flatMap((document) => document.expires_on ?? []);
            const expired = dates.some((date) => date < today);
            const expiring = !expired && dates.some((date) => date <= soon);
            return (
              <li key={driver.user_id}>
                <Link
                  href={`/ops/drivers/${driver.user_id}`}
                  className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-cream"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-text-primary">{driver.full_name}</p>
                    <p className="text-sm text-text-secondary">
                      {[
                        driver.company_name,
                        ft(`vehicleTypes.${driver.vehicle_type}`),
                        t("areaCount", { count: driver.areas.length }),
                        driver.submitted_at &&
                          format.dateTime(new Date(driver.submitted_at), { dateStyle: "medium" }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(expired || expiring) && (
                      <Badge variant={expired ? "destructive" : "warning"} className="gap-1">
                        <AlertTriangle className="size-3" strokeWidth={1} />
                        {t(expired ? "documentExpired" : "documentExpiring")}
                      </Badge>
                    )}
                    <DriverStatusBadge status={driver.status} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </AccountPage>
  );
}
