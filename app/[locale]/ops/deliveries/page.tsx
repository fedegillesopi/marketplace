import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getAdminUserId } from "@/lib/auth/admin";
import { listDeliveriesForOps, type DeliveryLane } from "@/lib/db/ops-queries";
import { DeliveryCard } from "@/components/ops/delivery-card";
import { cn } from "@/lib/utils";

const LANES: DeliveryLane[] = ["needs_courier", "scheduled", "in_transit", "problems", "delivered"];

const LANE_ACCENT: Record<DeliveryLane, string> = {
  needs_courier: "bg-saffron",
  scheduled: "bg-primary-light",
  in_transit: "bg-primary-main",
  problems: "bg-destructive",
  delivered: "bg-primary-dark",
};

export default async function OpsDeliveriesPage() {
  if (!(await getAdminUserId())) notFound();
  const t = await getTranslations("ops.portal");
  const items = await listDeliveriesForOps();
  const byLane = Object.fromEntries(LANES.map((lane) => [lane, items.filter((item) => item.lane === lane)])) as Record<
    DeliveryLane,
    typeof items
  >;
  const late = items.filter((item) => item.late).length;
  const quiqup = items.filter((item) => item.courier_provider === "quiqup" && item.lane !== "delivered").length;
  const drivers = items.filter((item) => item.job && item.lane !== "delivered").length;
  const manual = items.filter((item) => item.courier_provider === "manual" && item.lane !== "delivered").length;

  return (
    <main className="container mx-auto space-y-6 px-4 py-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-text-primary">{t("title")}</h1>
        <p className="text-sm text-text-secondary">{t("subtitle")}</p>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="rounded-2 border border-sand-line bg-others-white p-4">
          <p className="text-xs uppercase tracking-wider text-text-secondary">{t("lanes.needs_courier")}</p>
          <p className="text-2xl font-bold tabular-nums text-text-primary">{byLane.needs_courier.length}</p>
        </div>
        <div className={cn("rounded-2 border p-4", late > 0 ? "border-destructive bg-others-white" : "border-sand-line bg-others-white")}>
          <p className="text-xs uppercase tracking-wider text-text-secondary">{t("lateTotal")}</p>
          <p className={cn("text-2xl font-bold tabular-nums", late > 0 ? "text-destructive" : "text-text-primary")}>{late}</p>
        </div>
        <div className="rounded-2 border border-sand-line bg-others-white p-4">
          <p className="text-xs uppercase tracking-wider text-text-secondary">{t("activeQuiqup")}</p>
          <p className="text-2xl font-bold tabular-nums text-text-primary">{quiqup}</p>
        </div>
        <div className="rounded-2 border border-sand-line bg-others-white p-4">
          <p className="text-xs uppercase tracking-wider text-text-secondary">{t("activeManual")}</p>
          <p className="text-2xl font-bold tabular-nums text-text-primary">{manual}</p>
        </div>
        <div className="rounded-2 border border-sand-line bg-others-white p-4">
          <p className="text-xs uppercase tracking-wider text-text-secondary">{t("activeDrivers")}</p>
          <p className="text-2xl font-bold tabular-nums text-text-primary">{drivers}</p>
        </div>
      </section>

      <section>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {LANES.map((lane) => (
            <div key={lane} className="flex flex-col gap-3 rounded-2 bg-sand/50 p-3">
              <div className="flex items-center gap-2">
                <span className={cn("size-2 rounded-full", LANE_ACCENT[lane])} aria-hidden="true" />
                <h2 className="text-sm font-semibold text-text-primary">{t(`lanes.${lane}`)}</h2>
                <span className="ms-auto rounded-full bg-others-white px-2 text-xs tabular-nums text-text-secondary">
                  {byLane[lane].length}
                </span>
              </div>
              <p className="text-xs text-text-secondary">{t(`laneHints.${lane}`)}</p>
              {byLane[lane].length === 0 ? (
                <p className="rounded-1 border border-dashed border-sand-line p-4 text-center text-xs text-text-secondary">
                  {t("emptyLane")}
                </p>
              ) : (
                byLane[lane].map((item) => <DeliveryCard key={item.id} item={item} />)
              )}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
