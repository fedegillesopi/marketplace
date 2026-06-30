import { CheckEmailCard } from "@/components/check-email-card";

type Props = {
  searchParams: Promise<{ email?: string }>;
};

export default async function CheckEmailPage({ searchParams }: Props) {
  const { email } = await searchParams;

  return (
    <div className="flex w-full items-center justify-center p-6 md:p-20">
      <CheckEmailCard email={email || ""} />
    </div>
  );
}
