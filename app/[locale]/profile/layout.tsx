import { getAdminUserId } from "@/lib/auth/admin";
import { AccountShell } from "@/components/account/account-shell";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const isAdmin = Boolean(await getAdminUserId());
  return <AccountShell isAdmin={isAdmin}>{children}</AccountShell>;
}
