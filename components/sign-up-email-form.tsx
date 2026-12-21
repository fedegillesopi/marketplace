"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { Chrome } from "lucide-react";
import { signUpWithEmail } from "@/lib/actions/auth";

export function SignUpEmailForm({
  className,
  next = "/",
  ...props
}: React.ComponentPropsWithoutRef<"div"> & { next?: string }) {
  const t = useTranslations("auth");
  const ct = useTranslations("common");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const locale = useLocale();
  const router = useRouter();

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const result = await signUpWithEmail(email, locale, next);

    if (result?.error) {
      setError(result.rateLimited ? t("tooManyAttempts") : t("genericError"));
      setIsLoading(false);
      return;
    }

    router.push({
      pathname: "/auth/signup/check-email",
      query: next === "/" ? { email } : { email, next },
    });
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{ct("createAccount")}</CardTitle>
          <CardDescription>{t("signupDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleContinue}>
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="email">{ct("email")}</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={t("emailPlaceholder")}
                  dir="ltr"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {error && (
                <p className="text-sm text-red-500">{error}</p>
              )}
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? t("pleaseWait") : ct("continue")}
              </Button>
            </div>
          </form>
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">{t("or")}</span>
            </div>
          </div>
          <Button
            variant="outline"
            className="w-full gap-2"
            disabled
          >
            <Chrome className="h-4 w-4" />
            {ct("continueWithGoogle")}
          </Button>
          <div className="mt-4 text-center text-sm">
            {t("haveAccount")}{" "}
            <Link
              href={next === "/" ? "/auth/login" : { pathname: "/auth/login", query: { next } }}
              className="underline underline-offset-4">
              {ct("login")}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
