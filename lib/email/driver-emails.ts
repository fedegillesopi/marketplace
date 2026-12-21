import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { localePath } from "./order-emails";
import { getRecipient, sendEmail, type Recipient } from "./send";

type ReviewStatus = "approved" | "rejected" | "paused" | "removed";

const COPY = {
  en: {
    approved: ["You're approved to drive with UAE Resell", "Your documents are approved. We'll let you know when you can start taking deliveries."],
    rejected: ["Your driver application needs changes", "We reviewed your application and couldn't approve it yet. Read the note below, fix it and send it again."],
    paused: ["Your driver account is paused", "You won't receive deliveries while your driver account is paused. You can still buy and sell as usual."],
    removed: ["Your driver account is closed", "You can no longer take deliveries for UAE Resell. You can still buy and sell as usual."],
    note: "Note from our team",
    button: "View my application",
  },
  ar: {
    approved: ["تمت الموافقة عليك كسائق مع UAE Resell", "تمت الموافقة على مستنداتك. سنخبرك عندما يمكنك البدء في استلام التوصيلات."],
    rejected: ["طلبك للعمل كسائق يحتاج إلى تعديلات", "راجعنا طلبك ولم نتمكن من الموافقة عليه بعد. اقرأ الملاحظة أدناه، وعدّل طلبك ثم أرسله مرة أخرى."],
    paused: ["تم إيقاف حسابك كسائق مؤقتًا", "لن تستلم توصيلات أثناء إيقاف حسابك كسائق. يمكنك الاستمرار في البيع والشراء كالمعتاد."],
    removed: ["تم إغلاق حسابك كسائق", "لم يعد بإمكانك استلام توصيلات UAE Resell. يمكنك الاستمرار في البيع والشراء كالمعتاد."],
    note: "ملاحظة من فريقنا",
    button: "عرض طلبي",
  },
} as const;

export async function notifyDriverReviewed(driverId: string, status: ReviewStatus, note: string) {
  const to = await getRecipient(driverId);
  if (!to) return;
  const copy = COPY[to.locale];
  const [title, body] = copy[status];
  await sendEmail({
    to,
    type: `driver_${status}`,
    subject: title,
    content: {
      locale: to.locale,
      preheader: body,
      title,
      paragraphs: note && status !== "approved" ? [body, `${copy.note}: ${note}`] : [body],
      button: { label: copy.button, url: localePath(to.locale, "/drivers/apply") },
    },
  });
}

export async function notifyOpsDriverApplied(driverId: string) {
  const email = process.env.OPS_EMAIL?.trim();
  if (!email) return;
  const { data: driver } = await createAdminClient()
    .from("drivers")
    .select("full_name, vehicle_type")
    .eq("user_id", driverId)
    .maybeSingle();
  if (!driver) return;
  const to: Recipient = { id: "ops", email, locale: "en", name: null };
  await sendEmail({
    to,
    type: "ops_driver_applied",
    subject: `New driver application: ${driver.full_name}`,
    content: {
      locale: "en",
      preheader: "Review the documents in the ops panel.",
      title: "New driver application",
      paragraphs: ["A driver sent their application. Review the documents, then approve it or ask for changes."],
      rows: [
        ["Name", driver.full_name as string],
        ["Vehicle", driver.vehicle_type as string],
      ],
      button: { label: "Open in ops", url: localePath("en", `/ops/drivers/${driverId}`) },
    },
  });
}
