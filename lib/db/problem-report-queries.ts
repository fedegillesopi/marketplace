import "server-only";

import { createDbClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PROBLEM_PHOTOS_BUCKET } from "@/lib/orders/problem-reports";
import type { OrderProblemReport } from "./types";

export type ProblemReportWithPhotos = OrderProblemReport & { photoUrls: string[] };

async function withPhotos(report: OrderProblemReport): Promise<ProblemReportWithPhotos> {
  if (report.photo_paths.length === 0) return { ...report, photoUrls: [] };
  const { data } = await createAdminClient()
    .storage.from(PROBLEM_PHOTOS_BUCKET)
    .createSignedUrls(report.photo_paths, 3600);
  return {
    ...report,
    photoUrls: (data ?? []).flatMap((item) => (item.signedUrl ? [item.signedUrl] : [])),
  };
}

export async function getMyProblemReport(orderId: string): Promise<ProblemReportWithPhotos | null> {
  const db = await createDbClient();
  const { data, error } = await db
    .from("order_problem_reports")
    .select("*")
    .eq("order_id", orderId)
    .maybeSingle();
  if (error || !data) return null;
  return withPhotos(data as OrderProblemReport);
}

export async function getProblemReportForOps(orderId: string): Promise<ProblemReportWithPhotos | null> {
  const { data, error } = await createAdminClient()
    .from("order_problem_reports")
    .select("*")
    .eq("order_id", orderId)
    .maybeSingle();
  if (error || !data) return null;
  return withPhotos(data as OrderProblemReport);
}

export async function getReportedOrderIds(orderIds: string[]): Promise<Set<string>> {
  if (orderIds.length === 0) return new Set();
  const db = await createDbClient();
  const { data, error } = await db
    .from("order_problem_reports")
    .select("order_id")
    .in("order_id", orderIds);
  if (error) return new Set();
  return new Set((data ?? []).map((row) => row.order_id as string));
}
