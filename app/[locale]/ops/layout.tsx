import { notFound } from "next/navigation";
import { getAdminUserId } from "@/lib/auth/admin";
import { OpsNav } from "@/components/ops/ops-nav";

export default async function OpsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const adminId = await getAdminUserId();
  if (!adminId) notFound();
  return (
    <>
      <OpsNav />
      {children}
    </>
  );
}
