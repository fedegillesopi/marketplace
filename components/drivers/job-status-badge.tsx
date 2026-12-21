import { useTranslations } from "next-intl";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { JobStatus } from "@/lib/drivers/job-rules";

const VARIANTS: Record<JobStatus, BadgeProps["variant"]> = {
  open: "warning",
  accepted: "secondary",
  picked_up: "secondary",
  out_for_delivery: "default",
  delivered: "success",
  failed: "destructive",
  cancelled: "secondary",
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const t = useTranslations("drivers.jobs.statuses");
  return <Badge variant={VARIANTS[status]}>{t(status)}</Badge>;
}
