export const PROBLEM_REASONS = [
  "not_as_described",
  "damaged",
  "missing_parts",
  "not_received",
  "other",
] as const;

export type ProblemReason = (typeof PROBLEM_REASONS)[number];

export const PROBLEM_DESCRIPTION_MIN = 10;
export const PROBLEM_DESCRIPTION_MAX = 2000;
export const PROBLEM_PHOTOS_MAX = 5;
export const PROBLEM_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const PROBLEM_PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const SELLER_RESPONSE_MAX = 2000;
export const PROBLEM_PHOTOS_BUCKET = "problem-photos";

export function canReportProblem(order: {
  status: string;
  release_after: string | null;
  released_at: string | null;
}): boolean {
  return (
    order.status === "delivered" &&
    !order.released_at &&
    !!order.release_after &&
    new Date(order.release_after).getTime() > Date.now()
  );
}
