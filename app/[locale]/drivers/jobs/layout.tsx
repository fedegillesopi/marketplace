import { AccountShell } from "@/components/account/account-shell";
import { getAccountNav } from "@/lib/auth/account-nav";

export default async function DriverJobsLayout({ children }: { children: React.ReactNode }) {
  return <AccountShell {...await getAccountNav()}>{children}</AccountShell>;
}
