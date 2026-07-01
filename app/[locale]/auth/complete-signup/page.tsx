import { CompleteSignUpForm } from "@/components/complete-signup-form";

export default function CompleteSignUpPage() {
  return (
    <div className="flex w-full items-center justify-center p-6 md:p-20">
      <div className="w-full max-w-sm">
        <CompleteSignUpForm />
      </div>
    </div>
  );
}
