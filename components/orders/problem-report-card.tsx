import Image from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SellerResponseForm } from "./seller-response-form";
import type { ProblemReportWithPhotos } from "@/lib/db/problem-report-queries";
import type { OrderStatus } from "@/lib/orders/status";

type Props = {
  orderId: string;
  status: OrderStatus;
  report: ProblemReportWithPhotos | null;
  view: "buyer" | "seller" | "admin";
  children?: React.ReactNode;
};

export async function ProblemReportCard({ orderId, status, report, view, children }: Props) {
  const t = await getTranslations("problemReports");
  const format = await getFormatter();

  if (!report) {
    if (status !== "disputed") return null;
    return (
      <section className="space-y-2 rounded-2 border border-sand-line bg-others-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-text-primary">
          <AlertTriangle className="size-5 text-destructive" strokeWidth={1} />
          {t("cardDisputeTitle")}
        </h2>
        <p className="text-sm text-text-secondary">
          {view === "buyer" ? t("cardDisputeBuyer") : view === "seller" ? t("cardDisputeSeller") : t("ops.noReport")}
        </p>
      </section>
    );
  }

  const open = report.status === "open";
  const statusLabel = open
    ? t("statusOpen")
    : report.resolution === "released"
      ? t("statusReleased")
      : t("statusRefunded");

  return (
    <section className="space-y-4 rounded-2 border border-sand-line bg-others-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text-primary">
            <AlertTriangle className="size-5 text-destructive" strokeWidth={1} />
            {t("cardTitle")}
          </h2>
          <p className="text-sm text-text-secondary">
            {t("reportedOn", {
              date: format.dateTime(new Date(report.created_at), { dateStyle: "medium", timeStyle: "short" }),
            })}
          </p>
        </div>
        <Badge variant={open ? "warning" : "secondary"}>{statusLabel}</Badge>
      </div>

      {open && view !== "admin" && (
        <p className="rounded-1 bg-sand/50 p-3 text-sm text-text-primary">
          {view === "buyer" ? t("buyerOpenHint") : t("sellerOpenHint")}
        </p>
      )}

      <div className="space-y-1">
        <p className="text-sm font-medium text-text-primary">{t(`reasons.${report.reason}`)}</p>
        <p className="whitespace-pre-line text-sm text-text-primary">{report.description}</p>
      </div>

      {report.photoUrls.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {report.photoUrls.map((url, index) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer">
              <Image
                src={url}
                alt={t("photoAlt", { number: index + 1 })}
                width={96}
                height={96}
                unoptimized
                className="size-24 rounded-1 border border-sand-line object-cover"
              />
            </a>
          ))}
        </div>
      )}

      <div className="space-y-1 border-t border-sand-line pt-4">
        <p className="text-sm font-medium text-text-primary">{t("sellerResponse")}</p>
        {report.seller_response ? (
          <>
            <p className="whitespace-pre-line text-sm text-text-primary">{report.seller_response}</p>
            {report.seller_responded_at && (
              <p className="text-xs text-text-secondary">
                {format.dateTime(new Date(report.seller_responded_at), { dateStyle: "medium", timeStyle: "short" })}
              </p>
            )}
          </>
        ) : view === "seller" && open ? (
          <SellerResponseForm orderId={orderId} />
        ) : (
          <p className="text-sm text-text-secondary">{t("noResponse")}</p>
        )}
      </div>

      {!open && report.resolved_at && (
        <p className="text-xs text-text-secondary">
          {t("ops.resolvedOn", {
            date: format.dateTime(new Date(report.resolved_at), { dateStyle: "medium", timeStyle: "short" }),
          })}
          {view === "admin" && report.resolution_note && ` · ${report.resolution_note}`}
        </p>
      )}

      {children}
    </section>
  );
}
