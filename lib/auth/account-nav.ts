import "server-only";

import { getAdminUserId } from "@/lib/auth/admin";
import { getOwnDriverStatus } from "@/lib/db/driver-queries";

export async function getAccountNav() {
  const [adminId, driverStatus] = await Promise.all([getAdminUserId(), getOwnDriverStatus()]);
  return { isAdmin: Boolean(adminId), isDriver: Boolean(driverStatus), canSeeJobs: driverStatus === "approved" || driverStatus === "paused" };
}
