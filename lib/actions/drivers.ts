"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAdminUserId } from "@/lib/auth/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { notifyDriverReviewed, notifyOpsDriverApplied } from "@/lib/email/driver-emails";
import {
  DRIVER_AGREEMENT,
  DRIVER_DOCUMENT_TYPES,
  DRIVER_DOCUMENTS_BUCKET,
  DRIVER_REVIEW_TRANSITIONS,
  EDITABLE_DRIVER_STATUSES,
  REOPENABLE_DRIVER_STATUSES,
  documentExpires,
  documentProblems,
  driverDetailsSchema,
  dubaiToday,
  type DriverDetailsInput,
  type DriverDocumentType,
  type DriverField,
  type DriverStatus,
  type OperatorType,
} from "@/lib/drivers/rules";

export type DriverActionError =
  | "unauthorized"
  | "rateLimited"
  | "invalid"
  | "locked"
  | "changed"
  | "documentsIncomplete"
  | "documentsExpired"
  | "agreementMissing"
  | "agreementUnavailable"
  | "expiryInvalid"
  | "noteRequired"
  | "ownApplication"
  | "generic";

type Result = { success: true } | { error: DriverActionError; field?: DriverField };

async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function loadDriver(userId: string) {
  const { data, error } = await createAdminClient()
    .from("drivers")
    .select("user_id, status, operator_type, submitted_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data as {
    user_id: string;
    status: DriverStatus;
    operator_type: OperatorType;
    submitted_at: string | null;
  } | null;
}

async function loadDocuments(driverId: string) {
  const { data, error } = await createAdminClient()
    .from("driver_documents")
    .select("type, expires_on")
    .eq("driver_id", driverId);
  if (error) throw error;
  return (data ?? []) as { type: DriverDocumentType; expires_on: string | null }[];
}

async function recordDriverEvent(
  driverId: string,
  from: DriverStatus,
  to: DriverStatus,
  actorId: string,
  note?: string | null,
) {
  const { error } = await createAdminClient().from("driver_events").insert({
    driver_id: driverId,
    from_status: from,
    to_status: to,
    actor_id: actorId,
    note: note || null,
  });
  if (error) console.error("recordDriverEvent error:", driverId, error);
}

function revalidateDriver(driverId: string) {
  revalidatePath("/drivers/apply");
  revalidatePath("/ops/drivers");
  revalidatePath(`/ops/drivers/${driverId}`);
}

export async function saveDriverDetails(input: DriverDetailsInput): Promise<Result> {
  const userId = await currentUserId();
  if (!userId) return { error: "unauthorized" };
  if (!(await checkRateLimit(`driver-details:${userId}`, 15, 60000))) return { error: "rateLimited" };

  const parsed = driverDetailsSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "invalid", field: parsed.error.issues[0]?.path[0] as DriverField | undefined };
  }
  const details =
    parsed.data.operator_type === "individual"
      ? { ...parsed.data, company_name: null, trade_licence_number: null, company_contact: null }
      : parsed.data;

  const db = createAdminClient();
  try {
    const driver = await loadDriver(userId);
    if (!driver) {
      const { error } = await db.from("drivers").insert({ ...details, user_id: userId });
      if (error) throw error;
    } else {
      const { data, error } = await db
        .from("drivers")
        .update(details)
        .eq("user_id", userId)
        .in("status", [...EDITABLE_DRIVER_STATUSES])
        .select("user_id")
        .maybeSingle();
      if (error) throw error;
      if (!data) return { error: "locked" };
    }
  } catch (err) {
    console.error("saveDriverDetails error:", err);
    return { error: "generic" };
  }

  revalidateDriver(userId);
  return { success: true };
}

const documentSchema = z.object({
  type: z.enum(DRIVER_DOCUMENT_TYPES),
  fileName: z.string().regex(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|pdf)$/),
  expiresOn: z.iso.date().nullable(),
});

export async function saveDriverDocument(input: z.infer<typeof documentSchema>): Promise<Result> {
  const userId = await currentUserId();
  if (!userId) return { error: "unauthorized" };
  if (!(await checkRateLimit(`driver-document:${userId}`, 40, 60000))) return { error: "rateLimited" };

  const parsed = documentSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const { type, fileName, expiresOn } = parsed.data;
  if (documentExpires(type) && (!expiresOn || expiresOn < dubaiToday())) return { error: "expiryInvalid" };

  const db = createAdminClient();
  const bucket = db.storage.from(DRIVER_DOCUMENTS_BUCKET);
  const path = `${userId}/${fileName}`;

  try {
    const driver = await loadDriver(userId);
    if (!driver || !EDITABLE_DRIVER_STATUSES.includes(driver.status)) return { error: "locked" };

    const { data: stored } = await bucket.exists(path);
    if (!stored) return { error: "invalid" };

    const { data: previous } = await db
      .from("driver_documents")
      .select("path")
      .eq("driver_id", userId)
      .eq("type", type)
      .maybeSingle();

    const { error } = await db.from("driver_documents").upsert(
      {
        driver_id: userId,
        type,
        path,
        expires_on: documentExpires(type) ? expiresOn : null,
      },
      { onConflict: "driver_id,type" },
    );
    if (error) {
      await bucket.remove([path]);
      if (error.message.includes("driver_application_locked")) return { error: "locked" };
      throw error;
    }
    if (previous && previous.path !== path) await bucket.remove([previous.path as string]);
  } catch (err) {
    console.error("saveDriverDocument error:", err);
    return { error: "generic" };
  }

  revalidateDriver(userId);
  return { success: true };
}

export async function submitDriverApplication(): Promise<Result> {
  const userId = await currentUserId();
  if (!userId) return { error: "unauthorized" };
  if (!(await checkRateLimit(`driver-submit:${userId}`, 5, 60000))) return { error: "rateLimited" };

  try {
    const driver = await loadDriver(userId);
    if (!driver || !EDITABLE_DRIVER_STATUSES.includes(driver.status)) return { error: "locked" };

    const problems = documentProblems(await loadDocuments(userId), driver.operator_type);
    if (problems.missing.length > 0) return { error: "documentsIncomplete" };
    if (problems.expired.length > 0) return { error: "documentsExpired" };

    const { data, error } = await createAdminClient()
      .from("drivers")
      .update({ status: "applied", submitted_at: new Date().toISOString(), review_note: null })
      .eq("user_id", userId)
      .eq("status", driver.status)
      .select("user_id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return { error: "changed" };
    await recordDriverEvent(userId, driver.status, "applied", userId);
  } catch (err) {
    console.error("submitDriverApplication error:", err);
    return { error: "generic" };
  }

  try {
    await notifyOpsDriverApplied(userId);
  } catch (err) {
    console.error("notifyOpsDriverApplied failed:", userId, err);
  }
  revalidateDriver(userId);
  return { success: true };
}

export async function reopenDriverApplication(): Promise<Result> {
  const userId = await currentUserId();
  if (!userId) return { error: "unauthorized" };

  try {
    const driver = await loadDriver(userId);
    if (!driver || !REOPENABLE_DRIVER_STATUSES.includes(driver.status)) return { error: "locked" };
    const { data, error } = await createAdminClient()
      .from("drivers")
      .update({ status: "draft" })
      .eq("user_id", userId)
      .eq("status", driver.status)
      .select("user_id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return { error: "changed" };
    await recordDriverEvent(userId, driver.status, "draft", userId);
  } catch (err) {
    console.error("reopenDriverApplication error:", err);
    return { error: "generic" };
  }

  revalidateDriver(userId);
  return { success: true };
}

export async function acceptDriverAgreement(version: string): Promise<Result> {
  const userId = await currentUserId();
  if (!userId) return { error: "unauthorized" };
  if (!DRIVER_AGREEMENT) return { error: "agreementUnavailable" };
  if (version !== DRIVER_AGREEMENT.version) return { error: "changed" };

  try {
    const driver = await loadDriver(userId);
    if (!driver || driver.status === "removed") return { error: "locked" };
    const requestHeaders = await headers();
    const { error } = await createAdminClient()
      .from("driver_agreements")
      .upsert(
        {
          driver_id: userId,
          version,
          ip: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) || null,
          user_agent: requestHeaders.get("user-agent")?.slice(0, 400) || null,
        },
        { onConflict: "driver_id,version", ignoreDuplicates: true },
      );
    if (error) throw error;
  } catch (err) {
    console.error("acceptDriverAgreement error:", err);
    return { error: "generic" };
  }

  revalidateDriver(userId);
  return { success: true };
}

const reviewSchema = z.object({
  driverId: z.uuid(),
  to: z.enum(["approved", "rejected", "paused", "removed"]),
  submittedAt: z.string().max(64).nullable(),
  note: z.string().trim().max(1000),
});

export async function opsReviewDriver(input: z.infer<typeof reviewSchema>): Promise<Result> {
  const adminId = await getAdminUserId();
  if (!adminId) return { error: "unauthorized" };
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const { driverId, to, submittedAt, note } = parsed.data;
  if (driverId === adminId) return { error: "ownApplication" };
  if (to !== "approved" && !note) return { error: "noteRequired" };

  const db = createAdminClient();
  try {
    const driver = await loadDriver(driverId);
    if (
      !driver ||
      driver.submitted_at !== submittedAt ||
      !DRIVER_REVIEW_TRANSITIONS[driver.status].includes(to)
    ) {
      return { error: "changed" };
    }

    if (to === "approved") {
      const problems = documentProblems(await loadDocuments(driverId), driver.operator_type);
      if (problems.missing.length > 0) return { error: "documentsIncomplete" };
      if (problems.expired.length > 0) return { error: "documentsExpired" };
      if (!DRIVER_AGREEMENT) return { error: "agreementUnavailable" };
      const { data: agreement, error } = await db
        .from("driver_agreements")
        .select("version")
        .eq("driver_id", driverId)
        .eq("version", DRIVER_AGREEMENT.version)
        .maybeSingle();
      if (error) throw error;
      if (!agreement) return { error: "agreementMissing" };
    }

    let update = db
      .from("drivers")
      .update({
        status: to,
        review_note: to === "approved" ? null : note,
        reviewed_at: new Date().toISOString(),
        reviewed_by: adminId,
      })
      .eq("user_id", driverId)
      .eq("status", driver.status);
    if (driver.submitted_at) update = update.eq("submitted_at", driver.submitted_at);
    const { data, error } = await update.select("user_id").maybeSingle();
    if (error) throw error;
    if (!data) return { error: "changed" };
    await recordDriverEvent(driverId, driver.status, to, adminId, note);
  } catch (err) {
    console.error("opsReviewDriver error:", err);
    return { error: "generic" };
  }

  try {
    await notifyDriverReviewed(driverId, to, note);
  } catch (err) {
    console.error("notifyDriverReviewed failed:", driverId, err);
  }
  revalidateDriver(driverId);
  return { success: true };
}
