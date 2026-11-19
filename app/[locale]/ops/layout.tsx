import { notFound } from "next/navigation";
import { getAdminUserId } from "@/lib/auth/admin";

export default async function OpsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const adminId = await getAdminUserId();
  if (!adminId) notFound();
  return <>{children}</>;
}
