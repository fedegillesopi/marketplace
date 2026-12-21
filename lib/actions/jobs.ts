"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { getAdminUserId } from "@/lib/auth/admin";
import {
  acceptJob,
  completeDelivery,
  confirmPickup,
  failJob,
  publishJob,
  releaseJob,
  startDelivery,
  withdrawJob,
} from "@/lib/drivers/jobs";
import {
  DELIVERY_FAILURE_REASONS,
  FAILURE_NOTE_MAX,
  JOB_NOTE_MAX,
  JOB_PHOTO_NAME,
  PICKUP_FAILURE_REASONS,
  type JobResult,
} from "@/lib/drivers/job-rules";
import { checkRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const uuid = z.string().uuid();
const photo = z.string().regex(JOB_PHOTO_NAME);

async function asDriver(
  jobId: string,
  action: (driverId: string) => Promise<JobResult>,
): Promise<JobResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "unauthorized" };
    if (!uuid.safeParse(jobId).success) return { error: "invalid" };
    if (!(await checkRateLimit(`driver-job:${user.id}`, 20, 60000))) return { error: "rateLimited" };

    const result = await action(user.id);
    revalidatePath("/drivers/jobs");
    revalidatePath(`/drivers/jobs/${jobId}`);
    return result;
  } catch (err) {
    console.error("driver job action error:", jobId, err);
    return { error: "generic" };
  }
}

export async function acceptDeliveryJob(jobId: string): Promise<JobResult> {
  return asDriver(jobId, (driverId) => acceptJob(jobId, driverId));
}

export async function releaseDeliveryJob(jobId: string): Promise<JobResult> {
  return asDriver(jobId, (driverId) => releaseJob(jobId, driverId));
}

export async function confirmJobPickup(jobId: string, fileName: string): Promise<JobResult> {
  if (!photo.safeParse(fileName).success) return { error: "photoMissing" };
  return asDriver(jobId, (driverId) => confirmPickup(jobId, driverId, fileName));
}

export async function startJobDelivery(jobId: string): Promise<JobResult> {
  return asDriver(jobId, (driverId) => startDelivery(jobId, driverId));
}

const proofSchema = z.union([
  z.object({ code: z.string().regex(/^[0-9]{6}$/) }),
  z.object({ photo }),
]);

export async function completeJobDelivery(
  jobId: string,
  input: z.infer<typeof proofSchema>,
): Promise<JobResult> {
  const proof = proofSchema.safeParse(input);
  if (!proof.success) return { error: "invalid" };
  return asDriver(jobId, (driverId) => completeDelivery(jobId, driverId, proof.data));
}

const failureSchema = z.object({
  reason: z.enum([...new Set([...PICKUP_FAILURE_REASONS, ...DELIVERY_FAILURE_REASONS])]),
  note: z.string().trim().max(FAILURE_NOTE_MAX),
});

export async function reportJobProblem(
  jobId: string,
  input: z.infer<typeof failureSchema>,
): Promise<JobResult> {
  const parsed = failureSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  return asDriver(jobId, (driverId) =>
    failJob(jobId, driverId, parsed.data.reason, parsed.data.note || null),
  );
}

type OpsActionResult = { success?: true; error?: string };

async function asAdmin(
  orderId: string,
  action: (adminId: string) => Promise<{ ok: true } | { ok: false; error: string }>,
): Promise<OpsActionResult> {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "Unauthorized" };
  if (!uuid.safeParse(orderId).success) return { error: "Invalid request" };
  try {
    const result = await action(adminId);
    if (!result.ok) return { error: result.error };
  } catch (err) {
    console.error("ops job action error:", orderId, err);
    return { error: "Something went wrong. Please try again." };
  }
  revalidatePath(`/ops/orders/${orderId}`);
  revalidatePath("/ops/deliveries");
  revalidatePath("/drivers/jobs");
  return { success: true };
}

export async function opsPublishJob(orderId: string, note: string): Promise<OpsActionResult> {
  const parsed = z.string().trim().max(JOB_NOTE_MAX).safeParse(note);
  if (!parsed.success) return { error: "Invalid request" };
  return asAdmin(orderId, (adminId) => publishJob(orderId, adminId, parsed.data || null));
}

export async function opsWithdrawJob(orderId: string): Promise<OpsActionResult> {
  return asAdmin(orderId, (adminId) => withdrawJob(orderId, adminId));
}
