"use client";

import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { safeNextPath } from "@/lib/auth/next-path";
import { createClient } from "@/lib/supabase/client";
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
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

export function CompleteSignUpForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  const t = useTranslations("auth");
  const ct = useTranslations("common");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const checkSession = async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        router.push("/auth/signup");
        return;
      }
      setCheckingAuth(false);
    };
    checkSession();
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError(ct("passwordsDoNotMatch"));
      return;
    }

    if (password.length < 6) {
      setError(ct("passwordMinLength"));
      return;
    }

    setIsLoading(true);

    try {
      const supabase = createClient();
      const { data: current } = await supabase.auth.getUser();
      const next = safeNextPath(current.user?.user_metadata?.signup_next);
      const { data, error } = await supabase.auth.updateUser({
        password,
        data: { full_name: fullName, signup_next: null },
      });

      if (error) throw error;
      if (data.user && fullName.trim()) {
        await supabase
          .from("profiles")
          .update({ full_name: fullName.trim() })
          .eq("id", data.user.id);
      }
      router.push(next);
    } catch (error: unknown) {
      console.error("completeSignUp error:", error);
      setError(t("genericError"));
    } finally {
      setIsLoading(false);
    }
  };

  if (checkingAuth) {
    return null;
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{ct("completeAccount")}</CardTitle>
          <CardDescription>{ct("setNameAndPassword")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit}>
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="full-name">{ct("fullName")}</Label>
                <Input
                  id="full-name"
                  type="text"
                  placeholder={t("namePlaceholder")}
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="password">{ct("password")}</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="confirm-password">{ct("confirmPassword")}</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
              {error && <p className="text-sm text-red-500">{error}</p>}
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? t("creatingAccount") : t("createAccountCta")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
