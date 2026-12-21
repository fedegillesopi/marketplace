export const DRIVER_APPLY_PATH = "/drivers/apply";

export function safeNextPath(value: string | string[] | undefined | null): string {
  return value === DRIVER_APPLY_PATH ? DRIVER_APPLY_PATH : "/";
}
