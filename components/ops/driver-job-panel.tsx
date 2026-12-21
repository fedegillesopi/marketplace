"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { JobStatusBadge } from "@/components/drivers/job-status-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import { opsPublishJob, opsWithdrawJob } from "@/lib/actions/jobs";
import { JOB_NOTE_MAX, WITHDRAWABLE_JOB_STATUSES } from "@/lib/drivers/job-rules";
import type { OpsJob } from "@/lib/db/ops-queries";

export function DriverJobPanel({
  orderId,
  job,
  pickupPhotoUrl,
  canPublish,
  pay,
}: {
  orderId: string;
  job: OpsJob | null;
  pickupPhotoUrl: string | null;
  canPublish: boolean;
  pay: number;
}) {
  const t = useTranslations("ops.job");
  const jt = useTranslations("drivers.jobs");
  const vt = useTranslations("drivers.form.vehicleTypes");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState("");

  function run(action: () => Promise<{ error?: string }>, message: string) {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(message);
      setNote("");
      router.refresh();
    });
  }

  if (!job && !canPublish) return null;

  return (
    <div className="space-y-4 rounded-1 border border-sand-line p-4">
      <h3 className="font-semibold text-text-primary">{t("title")}</h3>

      {job && (
        <div className="space-y-2 text-sm text-text-primary">
          <JobStatusBadge status={job.status} />
          <p>{t("pay", { pay: Number(job.driver_pay), fee: Number(job.delivery_fee) })}</p>
          {job.driver ? (
            <p>
              <Link href={`/ops/drivers/${job.driver.user_id}`} className="font-medium text-primary-main hover:underline">
                {job.driver.full_name}
              </Link>{" "}
              · <span dir="ltr">{job.driver.phone}</span> · {vt(job.driver.vehicle_type)}{" "}
              <span dir="ltr">{job.driver.vehicle_plate}</span>
            </p>
          ) : (
            job.status === "open" && <p className="text-text-secondary">{t("waiting")}</p>
          )}
          {job.ops_note && <p className="whitespace-pre-line text-text-secondary">{job.ops_note}</p>}
          {job.failure_reason && (
            <p className="text-destructive">
              {jt(`reasons.${job.failure_reason}`)}
              {job.failure_note && `: ${job.failure_note}`}
            </p>
          )}
          {job.status === "failed" && job.picked_up_at && (
            <p className="text-text-secondary">{t("driverHasItem")}</p>
          )}
          {pickupPhotoUrl && (
            <a href={pickupPhotoUrl} target="_blank" rel="noopener noreferrer" className="text-primary-main hover:underline">
              {t("pickupPhoto")}
            </a>
          )}
          {WITHDRAWABLE_JOB_STATUSES.includes(job.status) && (
            <div>
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => {
                  if (window.confirm(t(job.driver ? "withdrawAcceptedConfirm" : "withdrawConfirm"))) {
                    run(() => opsWithdrawJob(orderId), t("withdrawn"));
                  }
                }}
              >
                {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
                {t("withdraw")}
              </Button>
            </div>
          )}
        </div>
      )}

      {canPublish && (
        <div className="space-y-2">
          <Label htmlFor="ops-job-note">{t("note")}</Label>
          <Textarea
            id="ops-job-note"
            rows={2}
            maxLength={JOB_NOTE_MAX}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <p className="text-xs text-text-secondary">{t("noteHint")}</p>
          <Button disabled={pending} onClick={() => run(() => opsPublishJob(orderId, note), t("published"))}>
            {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
            {t("publish", { pay })}
          </Button>
        </div>
      )}
    </div>
  );
}
