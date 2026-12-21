import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowRight, DoorOpen, ImageIcon, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AcceptJobButton } from "@/components/drivers/job-actions";
import { JobStatusBadge } from "@/components/drivers/job-status-badge";
import { Link } from "@/i18n/navigation";
import type { JobSummary } from "@/lib/db/job-queries";

export async function JobRoute({ job }: { job: JobSummary }) {
  const t = await getTranslations("drivers.jobs");
  const at = await getTranslations("delivery.areas");
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-primary">
      <span>{job.pickupLocation || t("areaUnknown")}</span>
      <ArrowRight className="size-4 shrink-0 text-text-secondary rtl:rotate-180" strokeWidth={1} />
      <span>{job.deliveryArea ? at(job.deliveryArea) : t("areaUnknown")}</span>
    </p>
  );
}

export async function JobFacts({ job }: { job: JobSummary }) {
  const t = await getTranslations("drivers.jobs");
  const lt = await getTranslations("listingForm");
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-secondary">
      {job.itemSize && job.weightBand && (
        <span className="flex items-center gap-1.5">
          <Package className="size-4 shrink-0" strokeWidth={1} />
          {lt(`sizes.${job.itemSize}`)} · {lt(`weights.${job.weightBand}`)}
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <DoorOpen className="size-4 shrink-0" strokeWidth={1} />
        {t(job.leaveAtDoor ? "leaveAtDoor" : "handOver")}
      </span>
    </div>
  );
}

export async function JobCard({ job, view }: { job: JobSummary; view: "open" | "active" | "past" }) {
  const t = await getTranslations("drivers.jobs");
  const format = await getFormatter();
  const pay = format.number(job.pay, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  return (
    <article className="flex flex-col gap-4 rounded-2 border border-sand-line bg-others-white p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 gap-4">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-1 bg-cream">
          {job.imageUrl ? (
            <img src={job.imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <ImageIcon className="size-6 text-text-secondary" strokeWidth={1} />
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-text-primary">{job.title}</h3>
            {view !== "open" && <JobStatusBadge status={job.status} />}
            {view === "open" && job.inMyAreas && <Badge variant="success">{t("inMyAreas")}</Badge>}
          </div>
          <JobRoute job={job} />
          <JobFacts job={job} />
          {view === "open" && job.note && <p className="text-sm text-text-primary">{job.note}</p>}
          {view === "past" && job.closedAt && (
            <p className="text-sm text-text-secondary">
              {format.dateTime(new Date(job.closedAt), { dateStyle: "medium" })}
            </p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end sm:gap-2">
        <div className="sm:text-end">
          <p className="text-xs text-text-secondary">{t("youEarn")}</p>
          <p className="text-xl font-bold tabular-nums text-text-primary">AED {pay}</p>
        </div>
        {view === "open" && <AcceptJobButton jobId={job.id} pay={pay} />}
        {view === "active" && (
          <Link
            href={`/drivers/jobs/${job.id}`}
            className="text-sm font-medium text-primary-main hover:underline"
          >
            {t("openJob")}
          </Link>
        )}
      </div>
    </article>
  );
}
