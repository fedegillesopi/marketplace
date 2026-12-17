"use client";

import { Mail } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { signUpWithEmail } from "@/lib/actions/auth";
import { useState } from "react";
import { useLocale } from "next-intl";

export function CheckEmailCard({ email }: { email: string }) {
  const [resent, setResent] = useState(false);
  const locale = useLocale();

  const handleResend = async () => {
    await signUpWithEmail(email, locale);
    setResent(true);
  };

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary-light">
          <Mail className="h-6 w-6 text-primary-main" />
        </div>
        <CardTitle className="text-2xl">Check your email</CardTitle>
        <CardDescription>
          We sent a confirmation link to{" "}
          <span className="font-medium text-foreground">{email}</span>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-center">
        <p className="text-sm text-muted-foreground">
          Click the link in the email to confirm your account.
        </p>
        <Button
          variant="outline"
          className="w-full"
          onClick={handleResend}
          disabled={resent}
        >
          {resent ? "Email sent" : "Resend email"}
        </Button>
        <p className="text-sm text-muted-foreground">
          Wrong email?{" "}
          <Link href="/auth/signup" className="underline underline-offset-4">
            Go back
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
