import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { renderEmail, renderText, type EmailContent, type EmailLocale } from "./layout";

export type Recipient = { id: string; email: string; locale: EmailLocale; name: string | null };

export async function getRecipient(userId: string): Promise<Recipient | null> {
  const admin = createAdminClient();
  const [{ data: authUser }, { data: profile }] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
  ]);
  const user = authUser?.user;
  if (!user?.email) return null;
  const locale = user.user_metadata?.locale === "ar" ? "ar" : "en";
  return { id: userId, email: user.email, locale, name: (profile?.full_name as string | null) ?? null };
}

export async function sendEmail(input: {
  to: Recipient;
  subject: string;
  content: EmailContent;
  type: string;
  idempotencyKey?: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn(`Email skipped (no RESEND_API_KEY): ${input.type} to ${input.to.id}`);
    return false;
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  if (input.idempotencyKey) headers["Idempotency-Key"] = input.idempotencyKey.slice(0, 256);

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers,
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "UAE Resell <noreply@uaeresell.com>",
        to: [input.to.email],
        reply_to: process.env.EMAIL_REPLY_TO || undefined,
        subject: input.subject,
        html: renderEmail(input.content),
        text: renderText(input.content),
        tags: [
          { name: "platform", value: "uae_resell" },
          { name: "type", value: input.type.replace(/[^a-zA-Z0-9_-]/g, "_") },
        ],
      }),
    });
    if (!response.ok) {
      console.error(`Resend error ${response.status} for ${input.type}:`, await response.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Email send failed for ${input.type}:`, err);
    return false;
  }
}
