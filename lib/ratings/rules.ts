export const RATING_WINDOW_DAYS = 30;
export const RATING_COMMENT_MAX = 500;

export type RatingError =
  | "unauthorized"
  | "rate_limited"
  | "invalid"
  | "not_found"
  | "not_completed"
  | "window_closed"
  | "already_rated"
  | "failed";

export function ratingDeadline(completedAt: string): Date {
  return new Date(new Date(completedAt).getTime() + RATING_WINDOW_DAYS * 24 * 60 * 60 * 1000);
}

export function isRatingOpen(completedAt: string | null, now = new Date()): boolean {
  if (!completedAt) return false;
  return now < ratingDeadline(completedAt);
}
