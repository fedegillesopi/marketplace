import { getAccountNav } from "@/lib/auth/account-nav";
import { AccountShell } from "@/components/account/account-shell";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  return <AccountShell {...await getAccountNav()}>{children}</AccountShell>;
}
