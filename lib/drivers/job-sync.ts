import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { notifyDriverJobCancelled } from "@/lib/email/driver-emails";
import { ACTIVE_JOB_STATUSES, DRIVER_ACTIVE_JOB_STATUSES, type JobStatus } from "@/lib/drivers/job-rules";
import type { OrderStatus } from "@/lib/orders/status";

export async function hasActiveJob(orderId: string): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from("delivery_jobs")
    .select("id")
    .eq("order_id", orderId)
    .in("status", ACTIVE_JOB_STATUSES)
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

export async function syncDeliveryJob(orderId: string, to: OrderStatus): Promise<void> {
  try {
    await applyOrderStatus(orderId, to);
  } catch (err) {
    console.error("syncDeliveryJob error:", orderId, to, err);
  }
}

async function applyOrderStatus(orderId: string, to: OrderStatus) {
  const now = new Date().toISOString();

  switch (to) {
    case "awaiting_pickup":
      await move(orderId, ["open"], { status: "cancelled", closed_at: now });
      return;
    case "picked_up":
      await move(orderId, ["open"], { status: "cancelled", closed_at: now });
      await move(orderId, ["accepted"], { status: "picked_up", picked_up_at: now });
      return;
    case "out_for_delivery":
      if (await move(orderId, ["accepted", "picked_up"], { status: "out_for_delivery" })) return;
      await resumeFailedJob(orderId);
      return;
    case "delivered":
      await move(orderId, DRIVER_ACTIVE_JOB_STATUSES, { status: "delivered", closed_at: now });
      return;
    case "delivery_failed":
      await move(orderId, ["open"], { status: "cancelled", closed_at: now });
      await move(orderId, DRIVER_ACTIVE_JOB_STATUSES, { status: "failed", closed_at: now });
      return;
    case "cancelled":
    case "refunded": {
      const job = await move(orderId, ACTIVE_JOB_STATUSES, { status: "cancelled", closed_at: now });
      if (job?.driver_id) await notifyDriverJobCancelled(job.driver_id, orderId);
      return;
    }
  }
}

async function move(orderId: string, from: JobStatus[], fields: Record<string, unknown>) {
  const { data, error } = await createAdminClient()
    .from("delivery_jobs")
    .update(fields)
    .eq("order_id", orderId)
    .in("status", from)
    .select("id, driver_id")
    .maybeSingle();
  if (error) throw error;
  return data as { id: string; driver_id: string | null } | null;
}

async function resumeFailedJob(orderId: string) {
  const db = createAdminClient();
  const { data: last, error } = await db
    .from("delivery_jobs")
    .select("id, status, driver_id, picked_up_at")
    .eq("order_id", orderId)
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (last?.status !== "failed" || !last.driver_id || !last.picked_up_at) return;
  const { error: updateError } = await db
    .from("delivery_jobs")
    .update({ status: "out_for_delivery", closed_at: null, failure_reason: null, failure_note: null })
    .eq("id", last.id)
    .eq("status", "failed");
  if (updateError) throw updateError;
}
