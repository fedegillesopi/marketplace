"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import {
  acceptDeliveryJob,
  completeJobDelivery,
  confirmJobPickup,
  releaseDeliveryJob,
  reportJobProblem,
  startJobDelivery,
} from "@/lib/actions/jobs";
import {
  FAILURE_NOTE_MAX,
  JOB_PHOTOS_BUCKET,
  failureReasonsFor,
  type FailureReason,
  type JobResult,
  type JobStatus,
} from "@/lib/drivers/job-rules";
import { InvalidImageError, prepareListingImage } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

class UploadError extends Error {}

async function uploadJobPhoto(orderId: string, file: File): Promise<string> {
  const body = await prepareListingImage(file);
  const fileName = `${crypto.randomUUID()}.jpg`;
  const { error } = await createClient()
    .storage.from(JOB_PHOTOS_BUCKET)
    .upload(`${orderId}/${fileName}`, body, { contentType: "image/jpeg", upsert: false });
  if (error) throw new UploadError(error.message);
  return fileName;
}

function useJobAction() {
  const t = useTranslations("drivers.jobs");
  const et = useTranslations("drivers.jobErrors");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run(action: () => Promise<JobResult>, message: string, next?: string) {
    setPending(true);
    try {
      const result = await action();
      if ("error" in result) {
        toast.error(et(result.error));
        router.refresh();
        return;
      }
      toast.success(message);
      if (next) router.push(next);
      router.refresh();
    } catch (err) {
      if (err instanceof InvalidImageError) toast.error(t("photoUnreadable"));
      else if (err instanceof UploadError) toast.error(t("photoFailed"));
      else toast.error(et("generic"));
    } finally {
      setPending(false);
    }
  }

  return { t, pending, run };
}

export function AcceptJobButton({ jobId, pay }: { jobId: string; pay: string }) {
  const { t, pending, run } = useJobAction();
  return (
    <Button
      disabled={pending}
      onClick={() => {
        if (window.confirm(t("acceptConfirm", { pay }))) {
          run(() => acceptDeliveryJob(jobId), t("accepted"), `/drivers/jobs/${jobId}`);
        }
      }}
    >
      {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
      {t("accept")}
    </Button>
  );
}

function PhotoButton({
  label,
  pending,
  onPhoto,
}: {
  label: string;
  pending: boolean;
  onPhoto: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-label={label}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPhoto(file);
        }}
      />
      <Button size="lg" disabled={pending} onClick={() => inputRef.current?.click()}>
        {pending ? <Loader2 className="animate-spin" strokeWidth={1} /> : <Camera strokeWidth={1} />}
        {label}
      </Button>
    </>
  );
}

export function JobSteps({
  jobId,
  orderId,
  status,
  leaveAtDoor,
}: {
  jobId: string;
  orderId: string;
  status: JobStatus;
  leaveAtDoor: boolean;
}) {
  const { t, pending, run } = useJobAction();
  const [code, setCode] = useState("");

  if (status === "accepted") {
    return (
      <div className="space-y-3">
        <p className="text-sm text-text-secondary">{t("pickupHint")}</p>
        <div className="flex flex-wrap gap-2">
          <PhotoButton
            label={t("confirmPickup")}
            pending={pending}
            onPhoto={(file) =>
              run(async () => confirmJobPickup(jobId, await uploadJobPhoto(orderId, file)), t("pickedUp"))
            }
          />
          <Button
            size="lg"
            variant="outline"
            disabled={pending}
            onClick={() => {
              if (window.confirm(t("releaseConfirm"))) {
                run(() => releaseDeliveryJob(jobId), t("released"), "/drivers/jobs");
              }
            }}
          >
            {t("release")}
          </Button>
        </div>
      </div>
    );
  }

  if (status === "picked_up") {
    return (
      <div className="space-y-3">
        <p className="text-sm text-text-secondary">{t("startHint")}</p>
        <Button size="lg" disabled={pending} onClick={() => run(() => startJobDelivery(jobId), t("started"))}>
          {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
          {t("start")}
        </Button>
      </div>
    );
  }

  if (status !== "out_for_delivery") return null;

  return (
    <div className="space-y-5">
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          run(() => completeJobDelivery(jobId, { code }), t("deliveredDone"), "/drivers/jobs");
        }}
      >
        <Label htmlFor="job-code">{t("codeLabel")}</Label>
        <p className="text-sm text-text-secondary">{t("codeHint")}</p>
        <div className="flex flex-wrap gap-2">
          <Input
            id="job-code"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            maxLength={6}
            className="h-11 w-36 text-lg tracking-widest"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
          />
          <Button type="submit" size="lg" disabled={pending || code.length !== 6}>
            {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
            {t("confirmDelivery")}
          </Button>
        </div>
      </form>
      {leaveAtDoor && (
        <div className="space-y-2 border-t border-sand-line pt-5">
          <p className="text-sm text-text-secondary">{t("doorHint")}</p>
          <PhotoButton
            label={t("doorPhoto")}
            pending={pending}
            onPhoto={(file) =>
              run(
                async () => completeJobDelivery(jobId, { photo: await uploadJobPhoto(orderId, file) }),
                t("deliveredDone"),
                "/drivers/jobs",
              )
            }
          />
        </div>
      )}
    </div>
  );
}

export function ReportJobProblem({ jobId, status }: { jobId: string; status: JobStatus }) {
  const { t, pending, run } = useJobAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<FailureReason | "">("");
  const [note, setNote] = useState("");

  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        {t("problem")}
      </Button>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (reason) run(() => reportJobProblem(jobId, { reason, note }), t("problemSent"), "/drivers/jobs");
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="job-reason">{t("problemReason")}</Label>
        <Select value={reason} onValueChange={(value) => setReason(value as FailureReason)}>
          <SelectTrigger id="job-reason" className="bg-others-white">
            <SelectValue placeholder={t("problemChoose")} />
          </SelectTrigger>
          <SelectContent>
            {failureReasonsFor(status).map((item) => (
              <SelectItem key={item} value={item}>
                {t(`reasons.${item}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="job-problem-note">{t("problemNote")}</Label>
        <Textarea
          id="job-problem-note"
          rows={3}
          maxLength={FAILURE_NOTE_MAX}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      {status !== "accepted" && <p className="text-sm text-text-secondary">{t("keepItem")}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="destructive"
          disabled={pending || !reason || (reason === "other" && !note.trim())}
        >
          {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
          {t("problemSend")}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
