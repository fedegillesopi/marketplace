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
import { useLocale, useTranslations } from "next-intl";

export function CheckEmailCard({ email, next = "/" }: { email: string; next?: string }) {
  const ct = useTranslations("common");
  const [resent, setResent] = useState(false);
  const locale = useLocale();

  const handleResend = async () => {
    await signUpWithEmail(email, locale, next);
    setResent(true);
  };

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary-light">
          <Mail className="h-6 w-6 text-primary-main" />
        </div>
        <CardTitle className="text-2xl">{ct("checkYourEmail")}</CardTitle>
        <CardDescription>
          {ct.rich("confirmationSent", {
            email,
            b: (chunks) => (
              <span className="font-medium text-foreground" dir="ltr">
                {chunks}
              </span>
            ),
          })}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-center">
        <p className="text-sm text-muted-foreground">
          {ct("clickLinkToConfirm")}
        </p>
        <Button
          variant="outline"
          className="w-full"
          onClick={handleResend}
          disabled={resent}
        >
          {resent ? ct("emailSent") : ct("resendEmail")}
        </Button>
        <p className="text-sm text-muted-foreground">
          {ct("wrongEmail")}{" "}
          <Link
            href={next === "/" ? "/auth/signup" : { pathname: "/auth/signup", query: { next } }}
            className="underline underline-offset-4">
            {ct("goBack")}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
