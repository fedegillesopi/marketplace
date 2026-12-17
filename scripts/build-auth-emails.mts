import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderEmail, type EmailContent, type EmailLocale } from "../lib/email/layout.ts";

type Copy = Omit<EmailContent, "locale"> & { subject: string };
type Template = { name: string; en: Copy; ar: Copy };

const URL = "{{ .ConfirmationURL }}";
const CONFIRM_URL = "{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email";

const templates: Template[] = [
  {
    name: "confirmation",
    en: {
      subject: "Confirm your UAE Resell account",
      preheader: "One click to finish creating your account.",
      title: "Confirm your email",
      paragraphs: ["Thanks for joining UAE Resell. Confirm your email to finish creating your account and start buying and selling in Dubai."],
      button: { label: "Confirm email", url: CONFIRM_URL },
      footnote: "If you didn't create an account, you can ignore this email.",
    },
    ar: {
      subject: "أكّد حسابك في UAE Resell",
      preheader: "نقرة واحدة لإكمال إنشاء حسابك.",
      title: "أكّد بريدك الإلكتروني",
      paragraphs: ["شكرًا لانضمامك إلى UAE Resell. أكّد بريدك الإلكتروني لإكمال إنشاء حسابك والبدء في البيع والشراء في دبي."],
      button: { label: "تأكيد البريد", url: CONFIRM_URL },
      footnote: "إذا لم تنشئ حسابًا، يمكنك تجاهل هذه الرسالة.",
    },
  },
  {
    name: "magic_link",
    en: {
      subject: "Your UAE Resell sign-in link",
      preheader: "Sign in to UAE Resell with one click.",
      title: "Sign in to UAE Resell",
      paragraphs: ["Use the button below to sign in. The link works once and expires soon."],
      button: { label: "Sign in", url: URL },
      footnote: "If you didn't ask to sign in, you can ignore this email.",
    },
    ar: {
      subject: "رابط تسجيل الدخول إلى UAE Resell",
      preheader: "سجّل الدخول إلى UAE Resell بنقرة واحدة.",
      title: "سجّل الدخول إلى UAE Resell",
      paragraphs: ["استخدم الزر أدناه لتسجيل الدخول. يعمل الرابط مرة واحدة وتنتهي صلاحيته قريبًا."],
      button: { label: "تسجيل الدخول", url: URL },
      footnote: "إذا لم تطلب تسجيل الدخول، يمكنك تجاهل هذه الرسالة.",
    },
  },
  {
    name: "recovery",
    en: {
      subject: "Reset your UAE Resell password",
      preheader: "Choose a new password for your account.",
      title: "Reset your password",
      paragraphs: ["We received a request to reset the password for your UAE Resell account."],
      button: { label: "Choose a new password", url: URL },
      footnote: "If you didn't ask for this, you can ignore this email. Your password stays the same.",
    },
    ar: {
      subject: "إعادة تعيين كلمة المرور في UAE Resell",
      preheader: "اختر كلمة مرور جديدة لحسابك.",
      title: "إعادة تعيين كلمة المرور",
      paragraphs: ["تلقينا طلبًا لإعادة تعيين كلمة المرور لحسابك في UAE Resell."],
      button: { label: "اختر كلمة مرور جديدة", url: URL },
      footnote: "إذا لم تطلب ذلك، يمكنك تجاهل هذه الرسالة. تبقى كلمة مرورك كما هي.",
    },
  },
  {
    name: "email_change",
    en: {
      subject: "Confirm your new email for UAE Resell",
      preheader: "Confirm the change to your account email.",
      title: "Confirm your new email",
      paragraphs: ["Confirm that you want to change your UAE Resell email from {{ .Email }} to {{ .NewEmail }}."],
      button: { label: "Confirm new email", url: URL },
      footnote: "If you didn't ask for this change, contact us and keep using your current email.",
    },
    ar: {
      subject: "أكّد بريدك الجديد في UAE Resell",
      preheader: "أكّد تغيير البريد الإلكتروني لحسابك.",
      title: "أكّد بريدك الإلكتروني الجديد",
      paragraphs: ["أكّد أنك تريد تغيير بريدك في UAE Resell من {{ .Email }} إلى {{ .NewEmail }}."],
      button: { label: "تأكيد البريد الجديد", url: URL },
      footnote: "إذا لم تطلب هذا التغيير، تواصل معنا واستمر في استخدام بريدك الحالي.",
    },
  },
  {
    name: "invite",
    en: {
      subject: "You're invited to UAE Resell",
      preheader: "Accept your invitation to UAE Resell.",
      title: "You're invited to UAE Resell",
      paragraphs: ["You've been invited to create an account on UAE Resell, the marketplace for pre-owned items in Dubai."],
      button: { label: "Accept invitation", url: URL },
    },
    ar: {
      subject: "دعوة للانضمام إلى UAE Resell",
      preheader: "اقبل دعوتك إلى UAE Resell.",
      title: "أنت مدعو إلى UAE Resell",
      paragraphs: ["تمت دعوتك لإنشاء حساب في UAE Resell، سوق المنتجات المستعملة في دبي."],
      button: { label: "قبول الدعوة", url: URL },
    },
  },
  {
    name: "reauthentication",
    en: {
      subject: "Your UAE Resell verification code",
      preheader: "Use this code to confirm it's you.",
      title: "Confirm it's you",
      paragraphs: ["Enter this code to continue. It expires in a few minutes."],
      code: "{{ .Token }}",
      footnote: "If you didn't ask for a code, you can ignore this email.",
    },
    ar: {
      subject: "رمز التحقق من UAE Resell",
      preheader: "استخدم هذا الرمز لتأكيد هويتك.",
      title: "أكّد هويتك",
      paragraphs: ["أدخل هذا الرمز للمتابعة. تنتهي صلاحيته خلال دقائق."],
      code: "{{ .Token }}",
      footnote: "إذا لم تطلب رمزًا، يمكنك تجاهل هذه الرسالة.",
    },
  },
];

const outDir = join(process.cwd(), "supabase", "templates");
mkdirSync(outDir, { recursive: true });

const render = (copy: Copy, locale: EmailLocale) => {
  const content: EmailContent = { ...copy, locale };
  return renderEmail(content, { raw: true });
};

const subjects: string[] = [];
for (const t of templates) {
  const html = `{{ if eq .Data.locale "ar" }}${render(t.ar, "ar")}{{ else }}${render(t.en, "en")}{{ end }}\n`;
  writeFileSync(join(outDir, `${t.name}.html`), html);
  subjects.push(`| ${t.name} | {{ if eq .Data.locale "ar" }}${t.ar.subject}{{ else }}${t.en.subject}{{ end }} |`);
}
writeFileSync(join(outDir, "subjects.md"), `| Template | Subject |\n|---|---|\n${subjects.join("\n")}\n`);
console.log(`Wrote ${templates.length} templates to supabase/templates`);
