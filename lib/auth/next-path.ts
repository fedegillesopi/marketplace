export const DRIVER_APPLY_PATH = "/drivers/apply";

export const DRIVER_JOBS_PATH = "/drivers/jobs";

export function safeNextPath(value: string | string[] | undefined | null): string {
  return value === DRIVER_APPLY_PATH || value === DRIVER_JOBS_PATH ? value : "/";
}
