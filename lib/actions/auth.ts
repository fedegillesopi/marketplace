"use server";

import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

export async function signUpWithEmail(email: string, locale: string = "en") {
  if (!checkRateLimit(`signup:${email}`, 3, 60000)) {
    return { error: "Too many attempts. Please try again later.", rateLimited: true };
  }

  const supabase = await createClient();

  const tempPassword = crypto.randomUUID();

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  const { data, error } = await supabase.auth.signUp({
    email,
    password: tempPassword,
    options: {
      emailRedirectTo: `${siteUrl}/${locale}/auth/callback`,
      data: { locale: locale === "ar" ? "ar" : "en" },
    },
  });

  if (error) {
    const msg = typeof error === "string" ? error : error.message ?? "";
    if (msg.toLowerCase().includes("already registered")) {
      return { exists: true };
    }
    return { error: msg };
  }

  if (!data.user || (Array.isArray(data.user.identities) && data.user.identities.length === 0)) {
    return { exists: true };
  }

  return { success: true };
}
