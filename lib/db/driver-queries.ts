import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, createDbClient } from "@/lib/supabase/server";
import {
  DRIVER_AGREEMENT,
  DRIVER_DOCUMENTS_BUCKET,
  type Driver,
  type DriverDocument,
  type DriverStatus,
} from "@/lib/drivers/rules";

const SIGNED_URL_SECONDS = 600;

export async function getOwnDriverStatus(): Promise<DriverStatus | null> {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) return null;
  const db = await createDbClient();
  const { data } = await db.from("drivers").select("status").eq("user_id", user.id).maybeSingle();
  return (data?.status as DriverStatus | undefined) ?? null;
}

async function signDocuments(documents: DriverDocument[]): Promise<DriverDocument[]> {
  if (documents.length === 0) return [];
  const { data } = await createAdminClient()
    .storage.from(DRIVER_DOCUMENTS_BUCKET)
    .createSignedUrls(documents.map((document) => document.path), SIGNED_URL_SECONDS);
  const urls = new Map((data ?? []).map((item) => [item.path, item.signedUrl]));
  return documents.map((document) => ({ ...document, url: urls.get(document.path) || undefined }));
}

export type DriverApplication = {
  driver: Driver;
  documents: DriverDocument[];
  agreementAcceptedAt: string | null;
};

function normalizeDriver(row: Driver): Driver {
  return {
    ...row,
    available_from: row.available_from.slice(0, 5),
    available_to: row.available_to.slice(0, 5),
  };
}

export async function getOwnDriverApplication(userId: string): Promise<DriverApplication | null> {
  const db = await createDbClient();
  const { data: driver, error } = await db
    .from("drivers")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!driver) return null;

  const [documents, agreements] = await Promise.all([
    db.from("driver_documents").select("id, type, path, expires_on").eq("driver_id", userId),
    db.from("driver_agreements").select("version, accepted_at").eq("driver_id", userId),
  ]);
  if (documents.error) throw documents.error;

  return {
    driver: normalizeDriver(driver as Driver),
    documents: await signDocuments((documents.data ?? []) as DriverDocument[]),
    agreementAcceptedAt: acceptedCurrent(agreements.data),
  };
}

function acceptedCurrent(rows: { version: string; accepted_at: string }[] | null): string | null {
  return rows?.find((row) => row.version === DRIVER_AGREEMENT?.version)?.accepted_at ?? null;
}

export type DriverListItem = Pick<
  Driver,
  "user_id" | "status" | "full_name" | "operator_type" | "company_name" | "vehicle_type" | "areas" | "submitted_at"
> & { documents: { type: DriverDocument["type"]; expires_on: string | null }[] };

export async function listDriversForOps(status?: DriverStatus): Promise<DriverListItem[]> {
  let query = createAdminClient()
    .from("drivers")
    .select(
      "user_id, status, full_name, operator_type, company_name, vehicle_type, areas, submitted_at, documents:driver_documents(type, expires_on)",
    )
    .order("submitted_at", { ascending: true, nullsFirst: false })
    .limit(200);
  query = status ? query.eq("status", status) : query.neq("status", "draft");
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as DriverListItem[];
}

export type DriverEvent = {
  id: string;
  from_status: DriverStatus;
  to_status: DriverStatus;
  note: string | null;
  created_at: string;
};

export async function getDriverForOps(driverId: string) {
  const db = createAdminClient();
  const { data: driver, error } = await db
    .from("drivers")
    .select("*")
    .eq("user_id", driverId)
    .maybeSingle();
  if (error) throw error;
  if (!driver) return null;

  const [documents, agreements, events, authUser] = await Promise.all([
    db.from("driver_documents").select("id, type, path, expires_on").eq("driver_id", driverId),
    db.from("driver_agreements").select("version, accepted_at").eq("driver_id", driverId),
    db
      .from("driver_events")
      .select("id, from_status, to_status, note, created_at")
      .eq("driver_id", driverId)
      .order("created_at", { ascending: false })
      .limit(50),
    db.auth.admin.getUserById(driverId),
  ]);
  if (documents.error) throw documents.error;

  return {
    driver: normalizeDriver(driver as Driver),
    documents: await signDocuments((documents.data ?? []) as DriverDocument[]),
    agreementAcceptedAt: acceptedCurrent(agreements.data),
    events: (events.data ?? []) as DriverEvent[],
    email: authUser.data?.user?.email ?? null,
  };
}
