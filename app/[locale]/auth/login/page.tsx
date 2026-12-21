import { LoginForm } from "@/components/login-form";
import { safeNextPath } from "@/lib/auth/next-path";

type Props = { searchParams: Promise<{ next?: string | string[] }> };

export default async function LoginPage({ searchParams }: Props) {
  const next = safeNextPath((await searchParams).next);
  return (
    <div className="flex w-full items-center justify-center p-6 md:p-20">
      <div className="w-full max-w-sm">
        <LoginForm next={next} />
      </div>
    </div>
  );
}
