"use server";

import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { safeNextPath } from "@/lib/auth/next-path";
import { routing } from "@/i18n/routing";

const emailSchema = z.email().max(254);

export async function signUpWithEmail(
  rawEmail: string,
  rawLocale: string = "en",
  rawNext: string = "/",
) {
  const parsedEmail = emailSchema.safeParse(String(rawEmail ?? "").trim().toLowerCase());
  if (!parsedEmail.success) return { error: "Enter a valid email" };
  const email = parsedEmail.data;
  const locale = (routing.locales as readonly string[]).includes(rawLocale)
    ? rawLocale
    : routing.defaultLocale;

  if (!(await checkRateLimit(`signup:${email}`, 3, 60000))) {
    return { error: "Too many attempts. Please try again later.", rateLimited: true };
  }

  const supabase = await createClient();

  const tempPassword = crypto.randomUUID();

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  const { error } = await supabase.auth.signUp({
    email,
    password: tempPassword,
    options: {
      emailRedirectTo: `${siteUrl}/${locale}/auth/callback`,
      data: { locale, signup_next: safeNextPath(rawNext) },
    },
  });

  if (error) {
    const msg = typeof error === "string" ? error : error.message ?? "";
    if (msg.toLowerCase().includes("already registered")) {
      return { success: true };
    }
    return { error: msg };
  }

  return { success: true };
}
