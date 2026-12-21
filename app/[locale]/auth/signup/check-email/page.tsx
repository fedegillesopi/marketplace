import { CheckEmailCard } from "@/components/check-email-card";
import { safeNextPath } from "@/lib/auth/next-path";

type Props = {
  searchParams: Promise<{ email?: string; next?: string | string[] }>;
};

export default async function CheckEmailPage({ searchParams }: Props) {
  const { email, next } = await searchParams;

  return (
    <div className="flex w-full items-center justify-center p-6 md:p-20">
      <CheckEmailCard email={email || ""} next={safeNextPath(next)} />
    </div>
  );
}
