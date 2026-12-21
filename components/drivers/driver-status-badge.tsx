import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import type { DriverStatus } from "@/lib/drivers/rules";

const VARIANTS = {
  draft: "secondary",
  applied: "warning",
  approved: "success",
  rejected: "destructive",
  paused: "secondary",
  removed: "destructive",
} as const;

export async function DriverStatusBadge({ status }: { status: DriverStatus }) {
  const t = await getTranslations("drivers.statuses");
  return <Badge variant={VARIANTS[status]}>{t(status)}</Badge>;
}
