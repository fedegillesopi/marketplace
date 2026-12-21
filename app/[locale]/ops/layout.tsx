import { notFound } from "next/navigation";
import { getAdminUserId } from "@/lib/auth/admin";
import { getOwnDriverStatus } from "@/lib/db/driver-queries";
import { AccountShell } from "@/components/account/account-shell";

export default async function OpsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const adminId = await getAdminUserId();
  if (!adminId) notFound();
  return (
    <AccountShell isAdmin isDriver={Boolean(await getOwnDriverStatus())}>
      {children}
    </AccountShell>
  );
}
