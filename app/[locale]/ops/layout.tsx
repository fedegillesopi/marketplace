import { notFound } from "next/navigation";
import { getAdminUserId } from "@/lib/auth/admin";
import { getAccountNav } from "@/lib/auth/account-nav";
import { AccountShell } from "@/components/account/account-shell";

export default async function OpsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const adminId = await getAdminUserId();
  if (!adminId) notFound();
  return (
    <AccountShell {...await getAccountNav()}>
      {children}
    </AccountShell>
  );
}
