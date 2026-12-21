import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { z } from "zod/v4";
import { AccountPage } from "@/components/account/account-page";
import { JobSteps, ReportJobProblem } from "@/components/drivers/job-actions";
import { JobFacts, JobRoute } from "@/components/drivers/job-card";
import { JobStatusBadge } from "@/components/drivers/job-status-badge";
import { redirect } from "@/i18n/navigation";
import { DRIVER_JOBS_PATH } from "@/lib/auth/next-path";
import { getDriverJob } from "@/lib/db/job-queries";
import { DRIVER_ACTIVE_JOB_STATUSES } from "@/lib/drivers/job-rules";
import { orderReference } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("drivers.jobs");
  return { title: t("title"), robots: { index: false } };
}

export default async function DriverJobPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return redirect({
      href: { pathname: "/auth/login", query: { next: DRIVER_JOBS_PATH } },
      locale: await getLocale(),
    });
  }
  if (!z.string().uuid().safeParse(id).success) notFound();
  const job = await getDriverJob(user.id, id);
  if (!job) notFound();

  const [t, format] = await Promise.all([getTranslations("drivers.jobs"), getFormatter()]);
  const active = DRIVER_ACTIVE_JOB_STATUSES.includes(job.status);
  const paused = active && job.orderStatus === "disputed";
  const contact = job.pickup ?? job.dropoff;
  const notes = job.pickup ? job.pickup.window : job.dropoff?.instructions;

  return (
    <AccountPage title={job.title} breadcrumb={{ href: DRIVER_JOBS_PATH, label: t("title") }}>
      <div className="max-w-3xl space-y-6">
        <section className="space-y-4 rounded-2 border border-sand-line bg-others-white p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <JobStatusBadge status={job.status} />
              <p className="text-sm text-text-secondary" dir="ltr">
                {orderReference(job.orderId)}
              </p>
            </div>
            <div className="text-end">
              <p className="text-xs text-text-secondary">{t("youEarn")}</p>
              <p className="text-2xl font-bold tabular-nums text-text-primary">
                AED {format.number(job.pay, { maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>
          <JobRoute job={job} />
          <JobFacts job={job} />
          {job.note && (
            <p className="whitespace-pre-line rounded-1 bg-cream p-3 text-sm text-text-primary">{job.note}</p>
          )}
        </section>

        {contact && (
          <section className="space-y-3 rounded-2 border border-sand-line bg-others-white p-5 md:p-6">
            <h2 className="text-lg font-semibold text-text-primary">
              {t(job.pickup ? "pickupTitle" : "dropoffTitle")}
            </h2>
            <p className="whitespace-pre-line text-text-primary">{contact.address ?? t("areaUnknown")}</p>
            {notes && <p className="whitespace-pre-line text-sm text-text-secondary">{notes}</p>}
            <p className="text-text-primary">
              {contact.name}
              {contact.phone && (
                <>
                  {contact.name && " · "}
                  <a
                    href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
                    dir="ltr"
                    className="font-medium text-primary-main hover:underline"
                  >
                    {contact.phone}
                  </a>
                </>
              )}
            </p>
          </section>
        )}

        {active ? (
          <section className="space-y-5 rounded-2 border border-sand-line bg-others-white p-5 md:p-6">
            <h2 className="text-lg font-semibold text-text-primary">{t(`steps.${job.status}`)}</h2>
            {paused ? (
              <p className="text-text-primary">{t("onHold")}</p>
            ) : (
              <>
                <JobSteps
                  jobId={job.id}
                  orderId={job.orderId}
                  status={job.status}
                  leaveAtDoor={job.leaveAtDoor}
                />
                <div className="border-t border-sand-line pt-4">
                  <ReportJobProblem key={job.status} jobId={job.id} status={job.status} />
                </div>
              </>
            )}
          </section>
        ) : (
          <section className="space-y-2 rounded-2 border border-sand-line bg-others-white p-5 md:p-6">
            <p className="text-text-primary">{t(`closed.${job.status}`)}</p>
            {job.failureReason && (
              <p className="text-sm text-text-secondary">{t(`reasons.${job.failureReason}`)}</p>
            )}
          </section>
        )}
      </div>
    </AccountPage>
  );
}
