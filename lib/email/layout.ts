const C = {
  emerald: "#0B5D4B",
  pine: "#063A30",
  mint: "#D6EBE3",
  sand: "#E9DCC3",
  sandLine: "#D9CDB4",
  cream: "#FAF6EE",
  saffron: "#F2A316",
  saffronText: "#2A1B02",
  muted: "#5B6B64",
  white: "#FFFFFF",
} as const;

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans Arabic', sans-serif";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://uaeresell.com").replace(/\/$/, "");
export const EMAIL_LOGO_URL = "https://uaeresell.com/api/brand/email-logo";

export type EmailLocale = "en" | "ar";

export type EmailContent = {
  locale: EmailLocale;
  preheader: string;
  title: string;
  paragraphs: string[];
  button?: { label: string; url: string; tone?: "primary" | "money" };
  rows?: [string, string][];
  code?: string;
  footnote?: string;
};

const FOOTER = {
  en: {
    tagline: "Buy and sell pre-owned in Dubai, with your payment held until delivery.",
    linkHint: "If the button doesn't work, copy this link into your browser:",
    company: "UAE Resell, a marketplace by Off Plan International.",
  },
  ar: {
    tagline: "بيع وشراء المستعمل في دبي، مع الاحتفاظ بدفعتك حتى التسليم.",
    linkHint: "إذا لم يعمل الزر، انسخ هذا الرابط في متصفحك:",
    company: "UAE Resell، سوق من Off Plan International.",
  },
} as const;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type RenderOptions = { raw?: boolean };

export function renderEmail(content: EmailContent, options: RenderOptions = {}): string {
  const esc = options.raw ? (v: string) => v : escapeHtml;
  const rtl = content.locale === "ar";
  const dir = rtl ? "rtl" : "ltr";
  const align = rtl ? "right" : "left";
  const footer = FOOTER[content.locale];

  const paragraphs = content.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.muted};">${esc(p)}</p>`,
    )
    .join("");

  const rows = content.rows?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;border-top:1px solid ${C.sandLine};">${content.rows
        .map(
          ([label, value]) =>
            `<tr><td style="padding:12px 0;border-bottom:1px solid ${C.sandLine};font-size:14px;color:${C.muted};text-align:${align};">${esc(label)}</td><td style="padding:12px 0;border-bottom:1px solid ${C.sandLine};font-size:14px;font-weight:600;color:${C.pine};text-align:${rtl ? "left" : "right"};">${esc(value)}</td></tr>`,
        )
        .join("")}</table>`
    : "";

  const code = content.code
    ? `<div style="margin:8px 0 24px;padding:16px;border-radius:12px;background:${C.mint};text-align:center;font-size:28px;letter-spacing:8px;font-weight:700;color:${C.pine};" dir="ltr">${esc(content.code)}</div>`
    : "";

  const button = content.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="border-radius:8px;background:${content.button.tone === "money" ? C.saffron : C.emerald};"><a href="${content.button.url}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:600;text-decoration:none;color:${content.button.tone === "money" ? C.saffronText : C.cream};">${esc(content.button.label)}</a></td></tr></table>
<p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:${C.muted};">${footer.linkHint}<br><a href="${content.button.url}" style="color:${C.emerald};word-break:break-all;">${content.button.url}</a></p>`
    : "";

  const footnote = content.footnote
    ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:${C.muted};">${esc(content.footnote)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="${content.locale}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(content.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.cream};font-family:${FONT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.cream};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;" dir="${dir}">
<tr><td style="background:${C.emerald};border-radius:16px 16px 0 0;padding:24px 32px;text-align:${align};">
<a href="${SITE_URL}" style="text-decoration:none;"><img src="${EMAIL_LOGO_URL}" width="180" height="40" alt="UAE Resell" style="display:inline-block;border:0;"></a>
</td></tr>
<tr><td style="background:${C.white};border:1px solid ${C.sandLine};border-top:0;border-radius:0 0 16px 16px;padding:32px;text-align:${align};">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;font-weight:700;color:${C.pine};">${esc(content.title)}</h1>
${paragraphs}${code}${rows}${button}${footnote}
</td></tr>
<tr><td style="padding:24px 8px;text-align:center;font-size:12px;line-height:1.6;color:${C.muted};">
<p style="margin:0 0 4px;">${footer.tagline}</p>
<p style="margin:0;"><a href="${SITE_URL}" style="color:${C.emerald};text-decoration:none;">uaeresell.com</a> · ${footer.company}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function renderText(content: EmailContent): string {
  const lines = [content.title, "", ...content.paragraphs];
  if (content.code) lines.push("", content.code);
  if (content.rows?.length) lines.push("", ...content.rows.map(([l, v]) => `${l}: ${v}`));
  if (content.button) lines.push("", `${content.button.label}: ${content.button.url}`);
  if (content.footnote) lines.push("", content.footnote);
  lines.push("", FOOTER[content.locale].company, SITE_URL);
  return lines.join("\n");
}
