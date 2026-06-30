"use server";

import { createClient } from "@/lib/supabase/server";

export async function signUpWithEmail(email: string, locale: string = "en") {
  const supabase = await createClient();

  const tempPassword = crypto.randomUUID();

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  const { error } = await supabase.auth.signUp({
    email,
    password: tempPassword,
    options: {
      emailRedirectTo: `${siteUrl}/${locale}/auth/callback`,
    },
  });

  if (error?.message?.toLowerCase().includes("already registered")) {
    return { exists: true };
  }

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}
