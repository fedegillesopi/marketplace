import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { AccountPage } from "@/components/account/account-page";
import {
  AcceptAgreementForm,
  ReopenApplicationButton,
  SubmitApplicationButton,
} from "@/components/drivers/driver-application-actions";
import { DriverDetailsForm } from "@/components/drivers/driver-details-form";
import { DriverDocuments } from "@/components/drivers/driver-documents";
import { DriverStatusBadge } from "@/components/drivers/driver-status-badge";
import { redirect } from "@/i18n/navigation";
import { DRIVER_APPLY_PATH } from "@/lib/auth/next-path";
import { getOwnDriverApplication } from "@/lib/db/driver-queries";
import { getProfile } from "@/lib/db/queries";
import {
  DRIVER_AGREEMENT,
  EDITABLE_DRIVER_STATUSES,
  REOPENABLE_DRIVER_STATUSES,
  documentProblems,
  type Driver,
  type DriverDetailsInput,
} from "@/lib/drivers/rules";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("drivers.apply");
  return { title: t("title"), robots: { index: false } };
}

function toFormValues(driver: Driver | null, name: string, phone: string): DriverDetailsInput {
  return {
    full_name: driver?.full_name ?? name,
    phone: driver?.phone ?? phone,
    operator_type: driver?.operator_type ?? "individual",
    company_name: driver?.company_name ?? "",
    trade_licence_number: driver?.trade_licence_number ?? "",
    company_contact: driver?.company_contact ?? "",
    vehicle_type: driver?.vehicle_type ?? "car",
    vehicle_plate: driver?.vehicle_plate ?? "",
    areas: driver?.areas ?? [],
    days: driver?.days ?? [],
    available_from: driver?.available_from ?? "09:00",
    available_to: driver?.available_to ?? "18:00",
    accepts_same_day: driver?.accepts_same_day ?? false,
    uses_helpers: driver?.uses_helpers ?? false,
    iban: driver?.iban ?? "",
    trn: driver?.trn ?? "",
  };
}

function Panel({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-6 rounded-2 border border-sand-line bg-others-white p-5 md:p-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
        {body && <p className="text-sm text-text-secondary">{body}</p>}
      </div>
      {children}
    </section>
  );
}

export default async function DriverApplyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return redirect({
      href: { pathname: "/auth/login", query: { next: DRIVER_APPLY_PATH } },
      locale: await getLocale(),
    });
  }

  const [t, dt, format, application, profile] = await Promise.all([
    getTranslations("drivers.apply"),
    getTranslations("drivers.documents"),
    getFormatter(),
    getOwnDriverApplication(user.id),
    getProfile(user.id),
  ]);

  const driver = application?.driver ?? null;
  const documents = application?.documents ?? [];
  const editable = !driver || EDITABLE_DRIVER_STATUSES.includes(driver.status);
  const problems = driver ? documentProblems(documents, driver.operator_type) : null;
  const pendingDocuments = problems ? problems.missing.length + problems.expired.length : 0;

  return (
    <AccountPage title={t("title")} subtitle={t("subtitle")}>
      <div className="max-w-3xl space-y-6">
        {driver && driver.status !== "draft" && (
          <section className="space-y-3 rounded-2 border border-sand-line bg-others-white p-5 md:p-6">
            <DriverStatusBadge status={driver.status} />
            <p className="text-text-primary">{t(`statusBody.${driver.status}`)}</p>
            {driver.review_note && (
              <p className="whitespace-pre-line rounded-1 bg-cream p-3 text-sm text-text-primary">
                {driver.review_note}
              </p>
            )}
            {driver.submitted_at && (
              <p className="text-sm text-text-secondary">
                {t("sentOn", { date: format.dateTime(new Date(driver.submitted_at), { dateStyle: "long" }) })}
              </p>
            )}
            {REOPENABLE_DRIVER_STATUSES.includes(driver.status) && (
              <ReopenApplicationButton approved={driver.status === "approved"} />
            )}
          </section>
        )}

        {editable && (
          <Panel title={t("detailsTitle")} body={t("detailsBody")}>
            <DriverDetailsForm
              isNew={!driver}
              initial={toFormValues(driver, profile?.full_name ?? "", profile?.phone ?? "")}
            />
          </Panel>
        )}

        {editable && driver && (
          <Panel title={t("documentsTitle")} body={t("documentsBody")}>
            <DriverDocuments userId={user.id} operatorType={driver.operator_type} documents={documents} />
          </Panel>
        )}

        {!editable && driver && driver.status !== "removed" && (
          <Panel title={t("documentsTitle")}>
            <ul className="divide-y divide-sand-line">
              {documents.map((document) => (
                <li key={document.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0">
                  <span className="text-text-primary">{dt(`types.${document.type}`)}</span>
                  <span className={problems?.expired.includes(document.type) ? "text-destructive" : "text-text-secondary"}>
                    {document.expires_on
                      ? dt("expiresOnDate", {
                          date: format.dateTime(new Date(document.expires_on), { dateStyle: "medium", timeZone: "UTC" }),
                        })
                      : dt("noExpiry")}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {driver && driver.status !== "removed" && (
          <Panel title={t("agreementTitle")}>
            {application?.agreementAcceptedAt ? (
              <p className="text-sm text-text-secondary">
                {t("agreementAcceptedOn", {
                  date: format.dateTime(new Date(application.agreementAcceptedAt), { dateStyle: "long" }),
                })}
              </p>
            ) : DRIVER_AGREEMENT ? (
              <AcceptAgreementForm version={DRIVER_AGREEMENT.version} url={DRIVER_AGREEMENT.url} />
            ) : (
              <p className="text-sm text-text-secondary">{t("agreementPending")}</p>
            )}
          </Panel>
        )}

        {editable && driver && (
          <div className="flex flex-wrap items-center gap-4">
            <SubmitApplicationButton disabled={pendingDocuments > 0} />
            <p className="text-sm text-text-secondary">
              {pendingDocuments > 0 ? t("documentsLeft", { count: pendingDocuments }) : t("readyToSend")}
            </p>
          </div>
        )}
      </div>
    </AccountPage>
  );
}
