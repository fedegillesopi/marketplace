import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { z } from "zod/v4";
import { AccountPage } from "@/components/account/account-page";
import { DriverStatusBadge } from "@/components/drivers/driver-status-badge";
import { DriverReviewActions } from "@/components/ops/driver-review-actions";
import { getAdminUserId } from "@/lib/auth/admin";
import { getDriverForOps } from "@/lib/db/driver-queries";
import {
  DOCUMENT_EXPIRY_WARNING_DAYS,
  DRIVER_AGREEMENT,
  documentProblems,
  documentTypesFor,
  dubaiToday,
  isDocumentRequired,
} from "@/lib/drivers/rules";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

export default async function OpsDriverPage({ params }: Props) {
  const adminId = await getAdminUserId();
  if (!adminId) notFound();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const data = await getDriverForOps(id);
  if (!data) notFound();
  const { driver, documents, events, email, agreementAcceptedAt } = data;

  const [t, ft, dt, st, at, format] = await Promise.all([
    getTranslations("ops.drivers"),
    getTranslations("drivers.form"),
    getTranslations("drivers.documents"),
    getTranslations("drivers.statuses"),
    getTranslations("delivery.areas"),
    getFormatter(),
  ]);

  const problems = documentProblems(documents, driver.operator_type);
  const blockers = [
    problems.missing.length > 0 && t("blockers.missing", { count: problems.missing.length }),
    problems.expired.length > 0 && t("blockers.expired", { count: problems.expired.length }),
    !DRIVER_AGREEMENT
      ? t("blockers.agreementUnavailable")
      : !agreementAcceptedAt && t("blockers.agreementMissing"),
    adminId === id && t("blockers.own"),
  ].filter((blocker): blocker is string => Boolean(blocker));
  const soon = dubaiToday(DOCUMENT_EXPIRY_WARNING_DAYS);
  const yesNo = (value: boolean) => t(value ? "yes" : "no");

  const details: { label: string; value: string; ltr?: boolean }[] = [
    { label: ft("phone"), value: driver.phone, ltr: true },
    { label: t("email"), value: email ?? "—", ltr: true },
    { label: ft("operator_type"), value: ft(`operatorTypes.${driver.operator_type}`) },
    ...(driver.operator_type === "company"
      ? [
          { label: ft("company_name"), value: driver.company_name ?? "—" },
          { label: ft("trade_licence_number"), value: driver.trade_licence_number ?? "—", ltr: true },
          { label: ft("company_contact"), value: driver.company_contact ?? "—" },
        ]
      : []),
    { label: ft("vehicle_type"), value: ft(`vehicleTypes.${driver.vehicle_type}`) },
    { label: ft("vehicle_plate"), value: driver.vehicle_plate, ltr: true },
    { label: ft("areas"), value: driver.areas.map((area) => at(area)).join(", ") },
    { label: ft("days"), value: driver.days.map((day) => ft(`weekDays.${day}`)).join(", ") },
    { label: t("hours"), value: `${driver.available_from} – ${driver.available_to}`, ltr: true },
    { label: ft("accepts_same_day"), value: yesNo(driver.accepts_same_day) },
    { label: ft("uses_helpers"), value: yesNo(driver.uses_helpers) },
    { label: ft("iban"), value: driver.iban, ltr: true },
    { label: ft("trn"), value: driver.trn ?? "—", ltr: true },
  ];

  const panel = "space-y-4 rounded-2 border border-sand-line bg-others-white p-5";

  return (
    <AccountPage
      title={driver.full_name}
      breadcrumb={{ href: "/ops/drivers", label: t("title") }}
      actions={<DriverStatusBadge status={driver.status} />}
    >
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className={panel}>
            <h2 className="font-semibold text-text-primary">{t("documents")}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {documentTypesFor(driver.operator_type).map((type) => {
                const document = documents.find((item) => item.type === type);
                const expired = problems.expired.includes(type);
                const expiring = !expired && document?.expires_on && document.expires_on <= soon;
                return (
                  <li key={type} className="overflow-hidden rounded-1 border border-sand-line">
                    {document?.url && document.path.endsWith(".jpg") && (
                      <a href={document.url} target="_blank" rel="noopener noreferrer" className="block bg-cream">
                        <img src={document.url} alt={dt(`types.${type}`)} className="h-40 w-full object-contain" />
                      </a>
                    )}
                    <div className="space-y-1 p-3 text-sm">
                      <p className="font-medium text-text-primary">{dt(`types.${type}`)}</p>
                      {document ? (
                        <>
                          {document.expires_on && (
                            <p className={cn(expired || expiring ? "text-destructive" : "text-text-secondary")}>
                              {dt("expiresOnDate", {
                                date: format.dateTime(new Date(document.expires_on), {
                                  dateStyle: "medium",
                                  timeZone: "UTC",
                                }),
                              })}
                            </p>
                          )}
                          {document.url && (
                            <a
                              href={document.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary-main hover:underline"
                            >
                              {dt("view")}
                            </a>
                          )}
                        </>
                      ) : (
                        <p className="text-text-secondary">
                          {isDocumentRequired(type, driver.operator_type) ? t("notUploaded") : dt("optional")}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className={panel}>
            <h2 className="font-semibold text-text-primary">{t("details")}</h2>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {details.map((row) => (
                <div key={row.label}>
                  <dt className="text-text-secondary">{row.label}</dt>
                  <dd className="break-words text-text-primary">
                    {row.ltr ? <bdi dir="ltr">{row.value}</bdi> : row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <aside className="space-y-6">
          <section className={panel}>
            <h2 className="font-semibold text-text-primary">{t("review")}</h2>
            {driver.status !== "approved" && driver.status !== "removed" && blockers.length > 0 && (
              <div className="space-y-1 text-sm">
                <p className="font-medium text-text-primary">{t("cannotApprove")}</p>
                <ul className="list-disc space-y-1 ps-5 text-text-secondary">
                  {blockers.map((blocker) => (
                    <li key={blocker}>{blocker}</li>
                  ))}
                </ul>
              </div>
            )}
            <DriverReviewActions
              driverId={driver.user_id}
              status={driver.status}
              submittedAt={driver.submitted_at}
              canApprove={blockers.length === 0}
            />
          </section>

          <section className={panel}>
            <h2 className="font-semibold text-text-primary">{t("history")}</h2>
            <ol className="space-y-3 text-sm">
              {events.map((event) => (
                <li key={event.id}>
                  <p className="text-text-primary">
                    {st(event.from_status)} → {st(event.to_status)}
                  </p>
                  <p className="text-text-secondary">
                    {format.dateTime(new Date(event.created_at), { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                  {event.note && <p className="whitespace-pre-line text-text-primary">{event.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </AccountPage>
  );
}
