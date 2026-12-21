import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountPage } from "@/components/account/account-page";
import { JobCard } from "@/components/drivers/job-card";
import { Link, redirect } from "@/i18n/navigation";
import { DRIVER_APPLY_PATH, DRIVER_JOBS_PATH } from "@/lib/auth/next-path";
import { getDriverBoard, type JobSummary } from "@/lib/db/job-queries";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("drivers.jobs");
  return { title: t("title"), robots: { index: false } };
}

function JobList({ title, jobs, view, empty }: {
  title: string;
  jobs: JobSummary[];
  view: "open" | "active" | "past";
  empty?: string;
}) {
  if (jobs.length === 0 && !empty) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
      {jobs.length === 0 ? (
        <p className="rounded-2 border border-dashed border-sand-line p-6 text-center text-text-secondary">{empty}</p>
      ) : (
        jobs.map((job) => <JobCard key={job.id} job={job} view={view} />)
      )}
    </section>
  );
}

export default async function DriverJobsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const locale = await getLocale();
  if (!user) {
    return redirect({ href: { pathname: "/auth/login", query: { next: DRIVER_JOBS_PATH } }, locale });
  }

  const board = await getDriverBoard(user.id);
  if (!board) return redirect({ href: DRIVER_APPLY_PATH, locale });
  const t = await getTranslations("drivers.jobs");

  return (
    <AccountPage title={t("title")} subtitle={t("subtitle")}>
      <div className="max-w-4xl space-y-8">
        {board.blocker && (
          <section className="space-y-2 rounded-2 border border-sand-line bg-others-white p-5">
            <p className="text-text-primary">{t(`blockers.${board.blocker}`)}</p>
            <Link href={DRIVER_APPLY_PATH} className="text-sm font-medium text-primary-main hover:underline">
              {t("viewApplication")}
            </Link>
          </section>
        )}
        <JobList title={t("activeTitle")} jobs={board.active} view="active" />
        {!board.blocker && <JobList title={t("openTitle")} jobs={board.open} view="open" empty={t("openEmpty")} />}
        <JobList title={t("pastTitle")} jobs={board.past} view="past" />
      </div>
    </AccountPage>
  );
}
