import { SignUpEmailForm } from "@/components/sign-up-email-form";

export default function SignUpPage() {
  return (
    <div className="flex w-full items-center justify-center p-6 md:p-20">
      <div className="w-full max-w-sm">
        <SignUpEmailForm />
      </div>
    </div>
  );
}
