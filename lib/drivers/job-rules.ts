import { DRIVER_SHARE_RATE, roundMoney } from "@/lib/marketplace";
import type { OrderStatus } from "@/lib/orders/status";

export const JOB_STATUSES = [
  "open",
  "accepted",
  "picked_up",
  "out_for_delivery",
  "delivered",
  "failed",
  "cancelled",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const ACTIVE_JOB_STATUSES: JobStatus[] = ["open", "accepted", "picked_up", "out_for_delivery"];
export const DRIVER_ACTIVE_JOB_STATUSES: JobStatus[] = ["accepted", "picked_up", "out_for_delivery"];
export const WITHDRAWABLE_JOB_STATUSES: JobStatus[] = ["open", "accepted"];

export const PUBLISHABLE_ORDER_STATUSES: OrderStatus[] = ["paid", "awaiting_pickup", "delivery_failed"];

export const PICKUP_FAILURE_REASONS = [
  "seller_unavailable",
  "item_not_ready",
  "item_mismatch",
  "vehicle_issue",
  "other",
] as const;
export const DELIVERY_FAILURE_REASONS = [
  "buyer_unavailable",
  "wrong_address",
  "refused",
  "vehicle_issue",
  "other",
] as const;
export type FailureReason =
  | (typeof PICKUP_FAILURE_REASONS)[number]
  | (typeof DELIVERY_FAILURE_REASONS)[number];

export function failureReasonsFor(status: JobStatus): readonly FailureReason[] {
  return status === "accepted" ? PICKUP_FAILURE_REASONS : DELIVERY_FAILURE_REASONS;
}

export const JOB_NOTE_MAX = 500;
export const FAILURE_NOTE_MAX = 1000;
export const JOB_PHOTOS_BUCKET = "delivery-proofs";
export const JOB_PHOTO_NAME = /^[0-9a-f-]{36}\.jpg$/;

export function driverPay(deliveryFee: number, rate: number = DRIVER_SHARE_RATE): number {
  return roundMoney(deliveryFee * rate);
}

export type DeliveryJob = {
  id: string;
  order_id: string;
  driver_id: string | null;
  status: JobStatus;
  delivery_fee: number;
  driver_rate: number;
  driver_pay: number;
  ops_note: string | null;
  pickup_photo_path: string | null;
  failure_reason: FailureReason | null;
  failure_note: string | null;
  published_at: string;
  accepted_at: string | null;
  picked_up_at: string | null;
  closed_at: string | null;
};

export type JobBlocker = "notApproved" | "documentsExpired" | "agreementMissing";

export type JobError =
  | JobBlocker
  | "unauthorized"
  | "rateLimited"
  | "invalid"
  | "taken"
  | "ownOrder"
  | "tooManyJobs"
  | "changed"
  | "photoMissing"
  | "codeWrong"
  | "codeLocked"
  | "noteRequired"
  | "generic";

export type JobResult = { success: true } | { error: JobError };
