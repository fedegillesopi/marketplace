import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { quiqupIsHandling } from "@/lib/couriers/quiqup";
import { notifyDriverJobCancelled } from "@/lib/email/driver-emails";
import {
  DRIVER_MAX_ACTIVE_JOBS,
  DRIVER_SHARE_RATE,
  HANDOVER_CODE_MAX_ATTEMPTS,
} from "@/lib/marketplace";
import { getOrderForUpdate, recordOrderEvent, transitionOrder } from "@/lib/orders/service";
import {
  DRIVER_ACTIVE_JOB_STATUSES,
  JOB_PHOTO_NAME,
  JOB_PHOTOS_BUCKET,
  PUBLISHABLE_ORDER_STATUSES,
  WITHDRAWABLE_JOB_STATUSES,
  driverPay,
  failureReasonsFor,
  type DeliveryJob,
  type FailureReason,
  type JobBlocker,
  type JobResult,
} from "@/lib/drivers/job-rules";
import {
  DRIVER_AGREEMENT,
  documentProblems,
  type DriverDocumentType,
  type DriverStatus,
  type OperatorType,
} from "@/lib/drivers/rules";
import type { Order, OrderDelivery } from "@/lib/db/types";
import type { OrderStatus } from "@/lib/orders/status";

type OpsResult = { ok: true } | { ok: false; error: string };

async function loadDelivery(orderId: string): Promise<OrderDelivery | null> {
  const { data, error } = await createAdminClient()
    .from("order_deliveries")
    .select("*")
    .eq("order_id", orderId)
    .maybeSingle();
  if (error) throw error;
  return data as OrderDelivery | null;
}

export async function publishJob(orderId: string, adminId: string, note: string | null): Promise<OpsResult> {
  const [order, delivery] = await Promise.all([getOrderForUpdate(orderId), loadDelivery(orderId)]);
  if (!order || !delivery) return { ok: false, error: "Order not found" };
  if (delivery.method !== "courier") return { ok: false, error: "This order is picked up in person" };
  if (!PUBLISHABLE_ORDER_STATUSES.includes(order.status) || order.stripe_refund_id) {
    return { ok: false, error: "This order can't be published right now" };
  }
  if (order.status === "awaiting_pickup" && order.courier_pickup_at) {
    return { ok: false, error: "A courier pickup is already scheduled for this order" };
  }

  const db = createAdminClient();
  const { data: pickup } = await db
    .from("listing_pickups")
    .select("address")
    .eq("listing_id", order.listing_id)
    .maybeSingle();
  if (!pickup?.address) return { ok: false, error: "The seller has no pickup address" };
  const { data: seller } = await db.from("profiles").select("phone").eq("id", order.seller_id).maybeSingle();
  if (!seller?.phone) return { ok: false, error: "The seller has no phone number on their profile" };

  const { data: last, error: lastError } = await db
    .from("delivery_jobs")
    .select("status, picked_up_at")
    .eq("order_id", orderId)
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) throw lastError;
  if (order.status === "delivery_failed" && last?.status === "failed" && last.picked_up_at) {
    return {
      ok: false,
      error:
        "The last driver still has the item. Move the order to Out for delivery to retry with them, or to Awaiting pickup once the seller has it back.",
    };
  }

  const fee = Number(order.delivery_fee);
  const { data: job, error } = await db
    .from("delivery_jobs")
    .insert({
      order_id: orderId,
      delivery_fee: fee,
      driver_rate: DRIVER_SHARE_RATE,
      driver_pay: driverPay(fee),
      ops_note: note,
      published_by: adminId,
    })
    .select("id")
    .single();
  if (error || !job) {
    if (error?.code === "23505") return { ok: false, error: "This order is already on the job board" };
    throw error ?? new Error("Job not created");
  }

  const [current, currentDelivery] = await Promise.all([getOrderForUpdate(orderId), loadDelivery(orderId)]);
  if (current?.status !== order.status || !currentDelivery || quiqupIsHandling(currentDelivery)) {
    await db.from("delivery_jobs").delete().eq("id", job.id).eq("status", "open");
    return { ok: false, error: "The order changed or is booked with Quiqup. Reload and try again." };
  }

  await db.from("orders").update({ courier_provider: "driver" }).eq("id", orderId);
  await recordOrderEvent(
    orderId,
    order.status,
    order.status,
    { id: adminId, role: "admin" },
    "Published on the driver job board",
  );
  return { ok: true };
}

export async function withdrawJob(orderId: string, adminId: string): Promise<OpsResult> {
  const order = await getOrderForUpdate(orderId);
  if (!order) return { ok: false, error: "Order not found" };

  const db = createAdminClient();
  const { data: job, error } = await db
    .from("delivery_jobs")
    .update({ status: "cancelled", closed_at: new Date().toISOString() })
    .eq("order_id", orderId)
    .in("status", WITHDRAWABLE_JOB_STATUSES)
    .select("id, driver_id")
    .maybeSingle();
  if (error) throw error;
  if (!job) return { ok: false, error: "This job can no longer be withdrawn" };

  await db
    .from("orders")
    .update({ courier_provider: null, courier_pickup_at: null })
    .eq("id", orderId)
    .eq("courier_provider", "driver");
  await recordOrderEvent(
    orderId,
    order.status,
    order.status,
    { id: adminId, role: "admin" },
    "Withdrawn from the driver job board",
  );
  if (job.driver_id) {
    try {
      await notifyDriverJobCancelled(job.driver_id as string, orderId);
    } catch (err) {
      console.error("notifyDriverJobCancelled failed:", orderId, err);
    }
  }
  return { ok: true };
}

export async function getJobBlocker(driverId: string): Promise<JobBlocker | null> {
  const db = createAdminClient();
  const [driver, documents, agreements] = await Promise.all([
    db.from("drivers").select("status, operator_type").eq("user_id", driverId).maybeSingle(),
    db.from("driver_documents").select("type, expires_on").eq("driver_id", driverId),
    db.from("driver_agreements").select("version").eq("driver_id", driverId),
  ]);
  if (driver.error) throw driver.error;
  if (documents.error) throw documents.error;
  if (agreements.error) throw agreements.error;

  if ((driver.data?.status as DriverStatus | undefined) !== "approved") return "notApproved";
  const problems = documentProblems(
    (documents.data ?? []) as { type: DriverDocumentType; expires_on: string | null }[],
    driver.data?.operator_type as OperatorType,
  );
  if (problems.missing.length + problems.expired.length > 0) return "documentsExpired";
  if (!agreements.data?.some((row) => row.version === DRIVER_AGREEMENT?.version)) return "agreementMissing";
  return null;
}

async function loadJob(jobId: string): Promise<DeliveryJob | null> {
  const { data, error } = await createAdminClient()
    .from("delivery_jobs")
    .select("*")
    .eq("id", jobId)
    .maybeSingle();
  if (error) throw error;
  return data as DeliveryJob | null;
}

export async function acceptJob(jobId: string, driverId: string): Promise<JobResult> {
  const blocker = await getJobBlocker(driverId);
  if (blocker) return { error: blocker };

  const job = await loadJob(jobId);
  if (!job || job.status !== "open") return { error: "taken" };
  const order = await getOrderForUpdate(job.order_id);
  if (!order || !PUBLISHABLE_ORDER_STATUSES.includes(order.status) || order.stripe_refund_id) {
    return { error: "taken" };
  }
  if (order.buyer_id === driverId || order.seller_id === driverId) return { error: "ownOrder" };

  const db = createAdminClient();
  const { count, error: countError } = await db
    .from("delivery_jobs")
    .select("id", { count: "exact", head: true })
    .eq("driver_id", driverId)
    .in("status", DRIVER_ACTIVE_JOB_STATUSES);
  if (countError) throw countError;
  if ((count ?? 0) >= DRIVER_MAX_ACTIVE_JOBS) return { error: "tooManyJobs" };

  const { data: claimed, error } = await db
    .from("delivery_jobs")
    .update({ driver_id: driverId, status: "accepted", accepted_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("status", "open")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!claimed) return { error: "taken" };

  const actor = { id: driverId, role: "driver" as const };
  const note = "Accepted by one of our drivers";
  if (order.status === "awaiting_pickup") {
    await recordOrderEvent(order.id, order.status, order.status, actor, note);
    return { success: true };
  }

  const result = await transitionOrder(order, "awaiting_pickup", actor, {
    note,
    fields: { courier_provider: "driver", courier_pickup_at: null },
  });
  if (!result.ok) {
    await db
      .from("delivery_jobs")
      .update({ driver_id: null, status: "open", accepted_at: null })
      .eq("id", jobId)
      .eq("driver_id", driverId)
      .eq("status", "accepted");
    return { error: "changed" };
  }
  return { success: true };
}

export async function releaseJob(jobId: string, driverId: string): Promise<JobResult> {
  const { data: job, error } = await createAdminClient()
    .from("delivery_jobs")
    .update({ driver_id: null, status: "open", accepted_at: null })
    .eq("id", jobId)
    .eq("driver_id", driverId)
    .eq("status", "accepted")
    .select("order_id")
    .maybeSingle();
  if (error) throw error;
  if (!job) return { error: "changed" };

  const orderId = job.order_id as string;
  await recordOrderEvent(
    orderId,
    "awaiting_pickup",
    "awaiting_pickup",
    { id: driverId, role: "driver" },
    "The driver gave the job back. It is on the board again.",
  );
  return { success: true };
}

async function loadOwnJob(
  jobId: string,
  driverId: string,
  jobStatus: DeliveryJob["status"][],
  orderStatus: OrderStatus[],
): Promise<{ job: DeliveryJob; order: Order } | null> {
  const job = await loadJob(jobId);
  if (!job || job.driver_id !== driverId || !jobStatus.includes(job.status)) return null;
  const order = await getOrderForUpdate(job.order_id);
  if (!order || !orderStatus.includes(order.status) || order.stripe_refund_id) return null;
  return { job, order };
}

async function storedPhotoPath(orderId: string, fileName: string): Promise<string | null> {
  if (!JOB_PHOTO_NAME.test(fileName)) return null;
  const { data, error } = await createAdminClient()
    .storage.from(JOB_PHOTOS_BUCKET)
    .list(orderId, { limit: 1, search: fileName });
  if (error) throw error;
  return data?.some((file) => file.name === fileName) ? `${orderId}/${fileName}` : null;
}

export async function confirmPickup(jobId: string, driverId: string, photo: string): Promise<JobResult> {
  const own = await loadOwnJob(jobId, driverId, ["accepted"], ["awaiting_pickup"]);
  if (!own) return { error: "changed" };
  const path = await storedPhotoPath(own.order.id, photo);
  if (!path) return { error: "photoMissing" };

  const { error } = await createAdminClient()
    .from("delivery_jobs")
    .update({ pickup_photo_path: path })
    .eq("id", jobId)
    .eq("driver_id", driverId)
    .eq("status", "accepted");
  if (error) throw error;

  return advance(own.order, "picked_up", driverId, "Collected from the seller with a photo");
}

export async function startDelivery(jobId: string, driverId: string): Promise<JobResult> {
  const own = await loadOwnJob(jobId, driverId, ["picked_up"], ["picked_up"]);
  if (!own) return { error: "changed" };
  return advance(own.order, "out_for_delivery", driverId, "On the way to the buyer");
}

export async function completeDelivery(
  jobId: string,
  driverId: string,
  proof: { code: string } | { photo: string },
): Promise<JobResult> {
  const own = await loadOwnJob(jobId, driverId, ["out_for_delivery"], ["out_for_delivery"]);
  if (!own) return { error: "changed" };
  const delivery = await loadDelivery(own.order.id);
  if (!delivery) return { error: "changed" };
  const db = createAdminClient();

  if ("photo" in proof) {
    if (!delivery.leave_at_door) return { error: "invalid" };
    const path = await storedPhotoPath(own.order.id, proof.photo);
    if (!path) return { error: "photoMissing" };
    const { error } = await db
      .from("order_deliveries")
      .update({ proof_photo_path: path })
      .eq("order_id", own.order.id);
    if (error) throw error;
    return advance(own.order, "delivered", driverId, "Left at the door with a photo");
  }

  const { data: allowed, error } = await db.rpc("consume_handover_attempt", {
    p_order_id: own.order.id,
    p_max_attempts: HANDOVER_CODE_MAX_ATTEMPTS,
  });
  if (error) throw error;
  if (allowed !== true) return { error: "codeLocked" };
  if (delivery.handover_code !== proof.code) return { error: "codeWrong" };
  return advance(own.order, "delivered", driverId, "Delivered with the buyer's code");
}

export async function failJob(
  jobId: string,
  driverId: string,
  reason: FailureReason,
  note: string | null,
): Promise<JobResult> {
  const own = await loadOwnJob(jobId, driverId, DRIVER_ACTIVE_JOB_STATUSES, [
    "awaiting_pickup",
    "picked_up",
    "out_for_delivery",
  ]);
  if (!own) return { error: "changed" };
  if (!failureReasonsFor(own.job.status).includes(reason)) return { error: "invalid" };
  if (reason === "other" && !note) return { error: "noteRequired" };

  const { error } = await createAdminClient()
    .from("delivery_jobs")
    .update({ failure_reason: reason, failure_note: note })
    .eq("id", jobId)
    .eq("driver_id", driverId)
    .in("status", DRIVER_ACTIVE_JOB_STATUSES);
  if (error) throw error;

  return advance(own.order, "delivery_failed", driverId, `Driver reported: ${reason.replaceAll("_", " ")}`);
}

async function advance(order: Order, to: OrderStatus, driverId: string, note: string): Promise<JobResult> {
  const result = await transitionOrder(order, to, { id: driverId, role: "driver" }, { note });
  return result.ok ? { success: true } : { error: "changed" };
}
