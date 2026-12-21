import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { orderReference } from "@/lib/stripe";
import type { Offer, Order, OrderProblemReport } from "@/lib/db/types";
import type { ProblemReason } from "@/lib/orders/problem-reports";
import type { OrderStatus } from "@/lib/orders/status";
import { SITE_URL, type EmailContent, type EmailLocale } from "./layout";
import { getRecipient, sendEmail, type Recipient } from "./send";
import { RATING_WINDOW_DAYS } from "@/lib/ratings/rules";

type OrderInfo = Order & { listing: { title: string } | null };

type Built = { subject: string; content: EmailContent };

type ReportInfo = Pick<OrderProblemReport, "reason" | "description" | "status" | "resolution"> | null;

const REASON_LABELS: Record<ProblemReason, { en: string; ar: string }> = {
  not_as_described: { en: "Not as described", ar: "ليس كما هو موصوف" },
  damaged: { en: "Damaged", ar: "تالف" },
  missing_parts: { en: "Missing parts", ar: "أجزاء ناقصة" },
  not_received: { en: "Not received", ar: "لم يُستلم" },
  other: { en: "Other", ar: "أخرى" },
};

function reasonLabel(reason: ProblemReason, locale: EmailLocale) {
  return REASON_LABELS[reason]?.[locale] ?? reason;
}

async function loadReport(orderId: string): Promise<ReportInfo> {
  try {
    const { data } = await createAdminClient()
      .from("order_problem_reports")
      .select("reason, description, status, resolution")
      .eq("order_id", orderId)
      .maybeSingle();
    return (data as ReportInfo) ?? null;
  } catch {
    return null;
  }
}

export function localePath(locale: EmailLocale, path: string) {
  return `${SITE_URL}${locale === "ar" ? "/ar" : ""}${path}`;
}

export function money(value: number | string) {
  return `AED ${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function when(value: string, locale: EmailLocale) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-AE" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dubai",
  }).format(new Date(value));
}

async function loadOrder(orderId: string): Promise<OrderInfo | null> {
  const { data } = await createAdminClient()
    .from("orders")
    .select("*, listing:listing_id(title)")
    .eq("id", orderId)
    .maybeSingle();
  return (data as OrderInfo | null) ?? null;
}

function buyerEmail(order: OrderInfo, status: OrderStatus, to: Recipient, report: ReportInfo = null): Built | null {
  const ar = to.locale === "ar";
  const title = order.listing?.title ?? (ar ? "منتجك" : "your item");
  const ref = orderReference(order.id);
  const orderUrl = localePath(to.locale, `/dashboard/orders/${order.id}`);
  const rows: [string, string][] = [
    [ar ? "الطلب" : "Order", ref],
    [ar ? "المنتج" : "Item", title],
  ];

  switch (status) {
    case "awaiting_payment": {
      if (order.source === "buy_now" || !order.payment_due_at) return null;
      const due = when(order.payment_due_at, to.locale);
      const won = order.source === "auction";
      if (won && order.second_chance) {
        return {
          subject: ar ? `فرصة ثانية: ${title}` : `Second chance: ${title} can be yours`,
          content: {
            locale: to.locale,
            preheader: ar ? `ادفع قبل ${due} لتأمين المنتج.` : `Pay before ${due} to secure it.`,
            title: ar ? "فرصة ثانية في المزاد" : "A second chance at this auction",
            paragraphs: [
              ar
                ? `لم يدفع الفائز في المزاد، لذلك يمكنك شراء ${title} بسعر ${money(order.item_price)}، وهو أقصى مبلغ زايدت به. اختر طريقة التوصيل وادفع قبل ${due}.`
                : `The winning bidder didn't pay, so you can buy ${title} for ${money(order.item_price)}, your maximum bid. Choose delivery and pay before ${due}.`,
              ar
                ? "إذا لم تعد مهتمًا، اترك المهلة تنتهي. لن يُسجَّل أي شيء على حسابك."
                : "If you're no longer interested, just let the deadline pass. Nothing is recorded on your account.",
            ],
            rows: [...rows, [ar ? "السعر" : "Price", money(order.item_price)], [ar ? "ادفع قبل" : "Pay before", due]],
            button: { label: ar ? "ادفع الآن" : "Pay now", url: localePath(to.locale, `/dashboard/orders/${order.id}/checkout`), tone: "money" },
          },
        };
      }
      return {
        subject: ar
          ? won ? `فزت في المزاد: ${title}` : `تم قبول عرضك: ${title}`
          : won ? `You won the auction: ${title}` : `Your offer was accepted: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? `ادفع قبل ${due} لتأمين المنتج.` : `Pay before ${due} to secure it.`,
          title: ar ? (won ? "فزت في المزاد" : "تم قبول عرضك") : won ? "You won the auction" : "Your offer was accepted",
          paragraphs: [
            ar
              ? `${title} أصبح لك بسعر ${money(order.item_price)}. اختر طريقة التوصيل وادفع قبل ${due}.`
              : `${title} is yours for ${money(order.item_price)}. Choose delivery and pay before ${due}.`,
            ar
              ? "إذا لم تدفع في الوقت المحدد، ينتقل المنتج إلى مشترٍ آخر."
              : "If you don't pay in time, the item goes to another buyer.",
          ],
          rows: [...rows, [ar ? "السعر" : "Price", money(order.item_price)], [ar ? "ادفع قبل" : "Pay before", due]],
          button: { label: ar ? "ادفع الآن" : "Pay now", url: localePath(to.locale, `/dashboard/orders/${order.id}/checkout`), tone: "money" },
        },
      };
    }
    case "paid":
      return {
        subject: ar ? `تم استلام دفعتك: ${title}` : `Payment received: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? "نحتفظ بدفعتك حتى يصلك المنتج." : "We hold your payment until the item reaches you.",
          title: ar ? "تم استلام دفعتك" : "Payment received",
          paragraphs: [
            ar
              ? "شكرًا لك. تحتفظ UAE Resell بالمبلغ حتى تسليم المنتج، ولا يحصل البائع على أمواله قبل ذلك."
              : "Thank you. UAE Resell holds the money until the item is delivered; the seller isn't paid before that.",
            order.delivery_method === "local_pickup"
              ? ar
                ? "ستجد عنوان الاستلام ورمزك المكوّن من 6 أرقام في صفحة الطلب. أظهر الرمز للبائع عند الاستلام."
                : "Your order page shows the pickup address and your 6-digit code. Show the code to the seller when you collect."
              : ar
                ? "نحدد موعد المندوب مع البائع ونخبرك عندما يكون المنتج في الطريق."
                : "We're scheduling the courier with the seller and will tell you when it's on its way.",
          ],
          rows: [...rows, [ar ? "الإجمالي المدفوع" : "Total paid", money(order.total)]],
          button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
        },
      };
    case "out_for_delivery":
      if (order.courier_tracking_url) rows.push([ar ? "التتبع" : "Tracking", order.courier_tracking_url]);
      return {
        subject: ar ? `طلبك في الطريق: ${title}` : `On its way: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? "المندوب في طريقه إليك." : "The courier is on the way to you.",
          title: ar ? "طلبك في الطريق" : "Your order is on its way",
          paragraphs: [
            ar
              ? "سيصل المندوب قريبًا. جهّز رمزك المكوّن من 6 أرقام من صفحة الطلب لتسليمه عند الاستلام."
              : "The courier will arrive soon. Have your 6-digit code from the order page ready to give them.",
          ],
          rows,
          button: { label: ar ? "عرض الطلب والرمز" : "View order and code", url: orderUrl },
        },
      };
    case "delivered":
      return {
        subject: ar ? `تم التسليم: ${title}` : `Delivered: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? "أخبرنا إذا كانت هناك مشكلة قبل تحويل الدفعة للبائع." : "Tell us if something is wrong before the seller is paid.",
          title: ar ? "تم تسليم طلبك" : "Your order was delivered",
          paragraphs: [
            order.release_after
              ? ar
                ? `نتمنى أن يعجبك. إذا لم يكن المنتج كما هو موصوف، أبلغ عن مشكلة من صفحة الطلب مع صور قبل ${when(order.release_after, to.locale)}، وسنبقي دفعة البائع محجوزة حتى نراجع الأمر.`
                : `We hope you like it. If it isn't as described, report a problem from your order page with photos before ${when(order.release_after, to.locale)} and we'll keep the seller's payment on hold while we look into it.`
              : ar
                ? "نتمنى أن يعجبك. إذا لم يكن المنتج كما هو موصوف، أبلغ عن مشكلة من صفحة الطلب مع صور، وسنبقي دفعة البائع محجوزة حتى نراجع الأمر."
                : "We hope you like it. If it isn't as described, report a problem from your order page with photos and we'll keep the seller's payment on hold while we look into it.",
            ar
              ? "إذا كان كل شيء على ما يرام، اضغط \"استلمته\" في صفحة الطلب."
              : "If everything is fine, tap \"I received it\" on the order page.",
          ],
          rows,
          button: { label: ar ? "عرض الإيصال" : "View receipt", url: localePath(to.locale, `/dashboard/orders/${order.id}/receipt`) },
        },
      };
    case "completed":
      if (report?.resolution === "released") {
        return {
          subject: ar ? `تمت مراجعة بلاغك: ${title}` : `Your report was reviewed: ${title}`,
          content: {
            locale: to.locale,
            preheader: ar ? "أغلقنا البلاغ وحوّلنا الدفعة للبائع." : "We closed the report and paid the seller.",
            title: ar ? "تمت مراجعة بلاغك" : "Your report was reviewed",
            paragraphs: [
              ar
                ? "راجع فريقنا البلاغ والصور ورد البائع، وقررنا تحويل الدفعة للبائع. أُغلق البلاغ."
                : "Our team reviewed your report, the photos and the seller's response, and decided to release the payment to the seller. The report is now closed.",
              ar
                ? "إذا كانت لديك أسئلة، رد على هذا البريد الإلكتروني."
                : "If you have questions, reply to this email.",
            ],
            rows,
            button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
          },
        };
      }
      return {
        subject: ar ? `كيف كانت تجربتك مع ${title}؟` : `How did it go with ${title}?`,
        content: {
          locale: to.locale,
          preheader: ar ? "قيّم البائع وساعد المشترين الآخرين." : "Rate the seller and help other buyers.",
          title: ar ? "قيّم البائع" : "Rate the seller",
          paragraphs: [
            ar
              ? `اكتمل طلبك. شارك رأيك في البائع بتقييم من 1 إلى 5 نجوم وتعليق اختياري. يمكنك التقييم خلال ${RATING_WINDOW_DAYS} يومًا.`
              : `Your order is complete. Share how it went with a 1 to 5 star rating and an optional comment. You can rate within ${RATING_WINDOW_DAYS} days.`,
          ],
          rows,
          button: { label: ar ? "قيّم البائع" : "Rate the seller", url: orderUrl },
        },
      };
    case "cancelled":
    case "refunded":
      return {
        subject: ar ? `تم استرداد المبلغ: ${title}` : `Refund issued: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? `أعدنا ${money(order.total)} إلى بطاقتك.` : `We refunded ${money(order.total)} to your card.`,
          title: status === "cancelled" ? (ar ? "تم إلغاء الطلب" : "Order cancelled") : ar ? "تم استرداد المبلغ" : "Refund issued",
          paragraphs: [
            ...(report
              ? [
                  ar
                    ? "راجعنا البلاغ الذي أرسلته عن هذا الطلب وقررنا استرداد المبلغ لك."
                    : "We reviewed the problem you reported with this order and decided to refund you.",
                ]
              : []),
            ar
              ? `أعدنا ${money(order.total)} إلى البطاقة التي دفعت بها. قد يستغرق ظهوره في كشف حسابك من 5 إلى 10 أيام عمل.`
              : `We refunded ${money(order.total)} to the card you paid with. It can take 5 to 10 business days to show on your statement.`,
          ],
          rows,
          button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
        },
      };
    case "disputed":
      if (!report) return null;
      return {
        subject: ar ? `استلمنا بلاغك: ${title}` : `We received your report: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? "دفعة البائع محجوزة حتى نراجع الأمر." : "The seller's payment is on hold while we review it.",
          title: ar ? "استلمنا بلاغك" : "We received your report",
          paragraphs: [
            ar
              ? "شكرًا لإبلاغنا. أوقفنا تحويل الدفعة للبائع وسيراجع فريقنا البلاغ والصور. قد يضيف البائع ردًا، وسنخبرك بالقرار عبر البريد الإلكتروني."
              : "Thanks for letting us know. We've stopped the seller's payout and our team will review your report and photos. The seller may add a response, and we'll email you the outcome.",
          ],
          rows: [...rows, [ar ? "السبب" : "Reason", reasonLabel(report.reason, to.locale)]],
          button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
        },
      };
    case "payment_failed":
      if (!order.payment_due_at || order.source === "buy_now") return null;
      return {
        subject: ar ? `انتهت مهلة الدفع: ${title}` : `Payment deadline passed: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? "لم يُستلم الدفع في الوقت المحدد." : "We didn't receive the payment in time.",
          title: ar ? "انتهت مهلة الدفع" : "The payment deadline passed",
          paragraphs: [
            order.second_chance
              ? ar
                ? "انتهت مهلة عرض الفرصة الثانية دون دفع، لذلك أُلغي الطلب. لا يُسجَّل ذلك في حسابك."
                : "The second-chance offer expired without payment, so the order was cancelled. Nothing is recorded on your account."
              : ar
                ? "لم نستلم الدفع في الوقت المحدد، لذلك أُلغي الطلب. يتم تسجيل ذلك في حسابك."
                : "We didn't receive the payment in time, so the order was cancelled. This is recorded on your account.",
          ],
          rows,
        },
      };
    case "delivery_failed":
      return {
        subject: ar ? `تعذّر التسليم: ${title}` : `Delivery couldn't be completed: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? "سيتواصل معك فريقنا لترتيب موعد جديد." : "Our team will contact you to arrange a new time.",
          title: ar ? "تعذّر التسليم" : "Delivery couldn't be completed",
          paragraphs: [
            ar
              ? "لم نتمكن من إتمام التسليم. سيتواصل معك فريقنا لترتيب موعد جديد. دفعتك ما زالت محجوزة لدينا."
              : "We couldn't complete the delivery. Our team will contact you to arrange a new time. Your payment is still held by us.",
          ],
          rows,
          button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
        },
      };
    default:
      return null;
  }
}

function sellerEmail(order: OrderInfo, status: OrderStatus, to: Recipient, report: ReportInfo = null): Built | null {
  const ar = to.locale === "ar";
  const title = order.listing?.title ?? (ar ? "منتجك" : "your item");
  const ref = orderReference(order.id);
  const orderUrl = localePath(to.locale, `/dashboard/orders/${order.id}`);
  const rows: [string, string][] = [
    [ar ? "الطلب" : "Order", ref],
    [ar ? "المنتج" : "Item", title],
  ];

  switch (status) {
    case "paid":
      return {
        subject: ar ? `بعت ${title}` : `You sold ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? "دفع المشتري. إليك الخطوات التالية." : "The buyer has paid. Here's what happens next.",
          title: ar ? "بعت منتجك" : "You made a sale",
          paragraphs: [
            ar
              ? `دفع المشتري ثمن ${title}. نحتفظ بالمبلغ ونحوّل لك ${money(order.seller_amount)} بعد التسليم.`
              : `The buyer paid for ${title}. We hold the money and send you ${money(order.seller_amount)} after delivery.`,
            order.delivery_method === "local_pickup"
              ? ar
                ? "سيأتي المشتري لاستلامه من عنوانك. اطلب رمزه المكوّن من 6 أرقام وأدخله في صفحة الطلب عند التسليم."
                : "The buyer will collect it from your address. Ask for their 6-digit code and enter it on the order page when you hand it over."
              : ar
                ? "سنتواصل معك لتحديد موعد استلام المندوب. جهّز المنتج مغلفًا."
                : "We'll contact you to schedule the courier pickup. Please have the item packed and ready.",
          ],
          rows: [...rows, [ar ? "ستحصل على" : "You receive", money(order.seller_amount)]],
          button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
          footnote: ar
            ? "لاستلام أموالك تحتاج إلى حساب استلام مدفوعات. يمكنك إعداده من لوحة التحكم."
            : "To receive the money you need a payout account. You can set it up from your dashboard.",
        },
      };
    case "awaiting_pickup":
      if (!order.courier_pickup_at && order.courier_provider === "quiqup") {
        return {
          subject: ar ? `مندوب Quiqup سيستلم ${title}` : `A Quiqup courier will collect ${title}`,
          content: {
            locale: to.locale,
            preheader: ar ? "جهّز المنتج مغلفًا." : "Please have the item packed and ready.",
            title: ar ? "تم حجز المندوب" : "Courier booked",
            paragraphs: [
              ar
                ? "حجزنا مندوبًا من Quiqup لاستلام المنتج من عنوان الاستلام الخاص بك. سيتصل بك قبل الوصول. جهّز المنتج مغلفًا."
                : "We booked a Quiqup courier to collect the item from your pickup address. They will call you before arriving. Please have it packed and ready.",
            ],
            rows,
            button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
          },
        };
      }
      if (!order.courier_pickup_at && order.courier_provider === "driver") {
        return {
          subject: ar ? `سيستلم أحد سائقينا ${title}` : `One of our drivers will collect ${title}`,
          content: {
            locale: to.locale,
            preheader: ar ? "جهّز المنتج مغلفًا." : "Please have the item packed and ready.",
            title: ar ? "تم تعيين سائق" : "A driver took your delivery",
            paragraphs: [
              ar
                ? "سيستلم أحد سائقي UAE Resell المنتج من عنوان الاستلام الخاص بك. سيتصل بك للاتفاق على موعد وسيلتقط صورة للمنتج عند استلامه. جهّز المنتج مغلفًا."
                : "A UAE Resell driver will collect the item from your pickup address. They will call you to agree a time and take a photo of the item when they collect it. Please have it packed and ready.",
            ],
            rows,
            button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
          },
        };
      }
      if (!order.courier_pickup_at) return null;
      return {
        subject: ar ? `تم تحديد موعد الاستلام: ${title}` : `Pickup scheduled: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? `يأتي المندوب في ${when(order.courier_pickup_at, to.locale)}.` : `The courier comes on ${when(order.courier_pickup_at, to.locale)}.`,
          title: ar ? "تم تحديد موعد استلام المندوب" : "Courier pickup scheduled",
          paragraphs: [
            ar
              ? "جهّز المنتج مغلفًا في عنوان الاستلام في الموعد المحدد. إذا لم يكن جاهزًا، قد تُخصم تكلفة الرحلة."
              : "Please have the item packed at your pickup address at this time. If it isn't ready, the cost of the wasted trip may be charged.",
          ],
          rows: [...rows, [ar ? "الموعد" : "Pickup", when(order.courier_pickup_at, to.locale)]],
          button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
        },
      };
    case "delivered":
      return {
        subject: ar ? `تم التسليم: ${title}` : `Delivered: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? "أموالك في الطريق بعد فترة الانتظار." : "Your payout is on its way after the hold.",
          title: ar ? "تم تسليم منتجك" : "Your item was delivered",
          paragraphs: [
            order.release_after
              ? ar
                ? `نحوّل لك ${money(order.seller_amount)} بعد ${when(order.release_after, to.locale)} إذا لم يُبلغ المشتري عن مشكلة.`
                : `We'll send you ${money(order.seller_amount)} after ${when(order.release_after, to.locale)}, unless the buyer reports a problem.`
              : ar
                ? `نحوّل لك ${money(order.seller_amount)} بعد فترة الانتظار.`
                : `We'll send you ${money(order.seller_amount)} after the hold period.`,
          ],
          rows,
          button: { label: ar ? "عرض كشف المبيعات" : "View sales statement", url: localePath(to.locale, `/dashboard/orders/${order.id}/receipt`) },
        },
      };
    case "completed":
      return {
        subject: ar ? `تم تحويل ${money(order.seller_amount)}` : `Payout sent: ${money(order.seller_amount)}`,
        content: {
          locale: to.locale,
          preheader: ar ? "أُرسلت أموالك إلى حسابك في Stripe." : "Your money was sent to your Stripe account.",
          title: ar ? "تم تحويل أموالك" : "Your payout was sent",
          paragraphs: [
            ...(report?.resolution === "released"
              ? [
                  ar
                    ? "راجعنا بلاغ المشتري وقررنا تحويل الدفعة لك. أُغلق البلاغ."
                    : "We reviewed the buyer's report and decided to release your payment. The report is now closed.",
                ]
              : []),
            ar
              ? `حوّلنا ${money(order.seller_amount)} إلى حسابك في Stripe. يرسلها Stripe إلى حسابك البنكي خلال أيام عمل قليلة.`
              : `We sent ${money(order.seller_amount)} to your Stripe account. Stripe pays it into your bank within a few business days.`,
            ar
              ? `كيف كانت تجربتك مع المشتري؟ يمكنك تقييمه من صفحة الطلب خلال ${RATING_WINDOW_DAYS} يومًا.`
              : `How was the buyer? You can rate them from the order page within ${RATING_WINDOW_DAYS} days.`,
          ],
          rows: [...rows, [ar ? "قيّم المشتري" : "Rate the buyer", orderUrl]],
          button: { label: ar ? "عرض كشف المبيعات" : "View sales statement", url: localePath(to.locale, `/dashboard/orders/${order.id}/receipt`) },
        },
      };
    case "cancelled":
    case "refunded":
      return {
        subject: report
          ? ar ? `استُرد المبلغ للمشتري: ${title}` : `Buyer refunded: ${title}`
          : ar ? `أُلغي الطلب: ${title}` : `Order cancelled: ${title}`,
        content: {
          locale: to.locale,
          preheader: ar ? "استُرد المبلغ للمشتري." : "The buyer was refunded.",
          title: report
            ? ar ? "استُرد المبلغ للمشتري" : "The buyer was refunded"
            : ar ? "أُلغي الطلب" : "The order was cancelled",
          paragraphs: [
            report
              ? ar
                ? "راجعنا بلاغ المشتري وردك، وقررنا استرداد المبلغ للمشتري. لن تُحوَّل دفعة هذا الطلب. سيتواصل معك فريقنا بخصوص المنتج إذا لزم الأمر."
                : "We reviewed the buyer's report and your response, and decided to refund the buyer. There is no payout for this order. Our team will contact you about the item if needed."
              : order.delivered_at
                ? ar
                  ? "استُرد المبلغ للمشتري، لذلك لن تُحوَّل دفعة هذا الطلب. سيتواصل معك فريقنا إذا لزم الأمر."
                  : "The buyer was refunded, so there is no payout for this order. Our team will contact you if needed."
                : ar
                  ? "أُلغي هذا الطلب واستُرد المبلغ للمشتري. لا تسلّم المنتج."
                  : "This order was cancelled and the buyer was refunded. Please don't hand over the item.",
          ],
          rows,
          button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
        },
      };
    case "disputed":
      return {
        subject: ar ? `دفعتك محجوزة: ${title}` : `Payout on hold: ${title}`,
        content: {
          locale: to.locale,
          preheader: report
            ? ar ? "أبلغ المشتري عن مشكلة." : "The buyer reported a problem."
            : ar ? "فُتح نزاع على الدفع." : "A payment dispute was opened.",
          title: ar ? "دفعتك محجوزة" : "Your payout is on hold",
          paragraphs: report
            ? [
                ar
                  ? "أبلغ المشتري عن مشكلة في هذا الطلب. نحتفظ بالمبلغ حتى يراجع فريقنا الأمر."
                  : "The buyer reported a problem with this order. We're holding the payout while our team looks into it.",
                ar
                  ? "يمكنك قراءة البلاغ وإضافة ردك من صفحة الطلب. سنخبرك بالقرار عبر البريد الإلكتروني."
                  : "You can read the report and add your response from the order page. We'll email you the outcome.",
              ]
            : [
                ar
                  ? "فتح المشتري نزاعًا على الدفع لدى البنك المُصدر لبطاقته. نحتفظ بالمبلغ حتى يُحل النزاع وسنتواصل معك."
                  : "The buyer opened a payment dispute with their card issuer. We're holding the payout until it's resolved, and we'll contact you.",
              ],
          rows: report ? [...rows, [ar ? "السبب" : "Reason", reasonLabel(report.reason, to.locale)]] : rows,
          button: { label: ar ? "عرض الطلب" : "View order", url: orderUrl },
        },
      };
    default:
      return null;
  }
}

export function previewOrderEmail(
  order: OrderInfo,
  status: OrderStatus,
  role: "buyer" | "seller",
  locale: EmailLocale,
  report: ReportInfo = null,
): Built | null {
  const to: Recipient = { id: "preview", email: "preview@example.com", locale, name: null };
  return role === "buyer" ? buyerEmail(order, status, to, report) : sellerEmail(order, status, to, report);
}

export async function notifyOrderEvent(orderId: string, status: OrderStatus) {
  const order = await loadOrder(orderId);
  if (!order) return;

  const [buyer, seller, report] = await Promise.all([
    getRecipient(order.buyer_id),
    getRecipient(order.seller_id),
    ["disputed", "completed", "refunded", "cancelled"].includes(status) ? loadReport(order.id) : Promise.resolve(null),
  ]);
  const tasks: Promise<boolean>[] = [];

  if (buyer) {
    const built = buyerEmail(order, status, buyer, report);
    if (built) {
      tasks.push(sendEmail({ to: buyer, ...built, type: `order_${status}_buyer`, idempotencyKey: `order-${order.id}-${status}-buyer` }));
    }
  }
  if (seller) {
    const built = sellerEmail(order, status, seller, report);
    if (built) {
      tasks.push(sendEmail({ to: seller, ...built, type: `order_${status}_seller`, idempotencyKey: `order-${order.id}-${status}-seller` }));
    }
  }
  await Promise.all(tasks);
}

export async function notifyDeliveryQuote(orderId: string) {
  const order = await loadOrder(orderId);
  if (!order) return;
  const buyer = await getRecipient(order.buyer_id);
  if (!buyer) return;
  const ar = buyer.locale === "ar";
  const title = order.listing?.title ?? (ar ? "منتجك" : "your item");
  await sendEmail({
    to: buyer,
    type: "delivery_quote",
    idempotencyKey: `quote-${order.id}-${order.delivery_fee}`,
    subject: ar ? `سعر التوصيل جاهز: ${title}` : `Your delivery quote is ready: ${title}`,
    content: {
      locale: buyer.locale,
      preheader: ar ? `التوصيل ${money(order.delivery_fee)}.` : `Delivery is ${money(order.delivery_fee)}.`,
      title: ar ? "سعر التوصيل جاهز" : "Your delivery quote is ready",
      paragraphs: [
        ar
          ? `جهّز فريقنا سعر توصيل ${title}. يمكنك الآن الدفع لتأمين المنتج.`
          : `Our team prepared the delivery price for ${title}. You can now pay to secure it.`,
      ],
      rows: [
        [ar ? "المنتج" : "Item", money(order.item_price)],
        [ar ? "التوصيل" : "Delivery", money(order.delivery_fee)],
        [ar ? "الإجمالي" : "Total", money(order.total)],
      ],
      button: { label: ar ? "ادفع الآن" : "Pay now", url: localePath(buyer.locale, `/dashboard/orders/${order.id}/checkout`), tone: "money" },
    },
  });
}

export async function notifyOfferEvent(offer: Offer, event: "received" | "countered" | "declined") {
  const recipientId = offer.proposed_by === offer.buyer_id ? offer.seller_id : offer.buyer_id;
  const to = await getRecipient(event === "declined" ? offer.proposed_by : recipientId);
  if (!to) return;
  const { data: listing } = await createAdminClient()
    .from("listings")
    .select("title")
    .eq("id", offer.listing_id)
    .maybeSingle();
  const ar = to.locale === "ar";
  const title = (listing?.title as string | undefined) ?? (ar ? "منتج" : "a product");
  const chatUrl = localePath(to.locale, `/profile/chats/${offer.conversation_id}`);
  const amount = money(offer.amount);

  const copy = {
    received: {
      subject: ar ? `عرض جديد على ${title}` : `New offer on ${title}`,
      title: ar ? `عرض جديد: ${amount}` : `New offer: ${amount}`,
      body: ar
        ? `تلقيت عرضًا بقيمة ${amount} على ${title}. يمكنك القبول أو الرفض أو تقديم عرض مقابل خلال 48 ساعة.`
        : `You received an offer of ${amount} for ${title}. You can accept, decline or counter within 48 hours.`,
    },
    countered: {
      subject: ar ? `عرض مقابل على ${title}` : `Counteroffer on ${title}`,
      title: ar ? `عرض مقابل: ${amount}` : `Counteroffer: ${amount}`,
      body: ar
        ? `تلقيت عرضًا مقابلًا بقيمة ${amount} على ${title}. يمكنك القبول أو الرفض أو الرد خلال 48 ساعة.`
        : `You received a counteroffer of ${amount} for ${title}. You can accept, decline or reply within 48 hours.`,
    },
    declined: {
      subject: ar ? `رُفض عرضك على ${title}` : `Your offer on ${title} was declined`,
      title: ar ? "رُفض عرضك" : "Your offer was declined",
      body: ar
        ? `لم يقبل الطرف الآخر عرضك بقيمة ${amount} على ${title}. يمكنك تقديم عرض جديد من الدردشة.`
        : `Your offer of ${amount} for ${title} wasn't accepted. You can make a new one from the chat.`,
    },
  }[event];

  await sendEmail({
    to,
    type: `offer_${event}`,
    idempotencyKey: `offer-${offer.id}-${event}`,
    subject: copy.subject,
    content: {
      locale: to.locale,
      preheader: copy.body,
      title: copy.title,
      paragraphs: [copy.body],
      button: { label: ar ? "فتح الدردشة" : "Open chat", url: chatUrl },
    },
  });
}

export async function notifyReceiptConfirmed(orderId: string) {
  const order = await loadOrder(orderId);
  if (!order) return;
  const seller = await getRecipient(order.seller_id);
  if (!seller) return;
  const ar = seller.locale === "ar";
  const title = order.listing?.title ?? (ar ? "منتجك" : "your item");
  await sendEmail({
    to: seller,
    type: "order_receipt_confirmed_seller",
    idempotencyKey: `order-${order.id}-receipt-confirmed-seller`,
    subject: ar ? `أكد المشتري الاستلام: ${title}` : `The buyer confirmed receipt: ${title}`,
    content: {
      locale: seller.locale,
      preheader: ar ? "أموالك في الطريق." : "Your payout is on its way.",
      title: ar ? "أكد المشتري الاستلام" : "The buyer confirmed receipt",
      paragraphs: [
        ar
          ? `أكد المشتري أنه استلم ${title}. سنحوّل لك ${money(order.seller_amount)} خلال الدقائق القادمة ونرسل لك بريدًا عند إرسالها.`
          : `The buyer confirmed they received ${title}. We'll send you ${money(order.seller_amount)} in the next few minutes and email you when it's sent.`,
      ],
      rows: [
        [ar ? "الطلب" : "Order", orderReference(order.id)],
        [ar ? "ستحصل على" : "You receive", money(order.seller_amount)],
      ],
      button: { label: ar ? "عرض الطلب" : "View order", url: localePath(seller.locale, `/dashboard/orders/${order.id}`) },
    },
  });
}

export async function notifyOpsProblemReport(orderId: string, event: "reported" | "seller_responded") {
  const email = process.env.OPS_EMAIL?.trim();
  if (!email) return;
  const [order, report] = await Promise.all([loadOrder(orderId), loadReport(orderId)]);
  if (!order || !report) return;
  const to: Recipient = { id: "ops", email, locale: "en", name: null };
  const title = order.listing?.title ?? "an item";
  const reported = event === "reported";
  await sendEmail({
    to,
    type: `ops_problem_${event}`,
    idempotencyKey: `ops-problem-${order.id}-${event}`,
    subject: reported ? `Problem reported: ${title}` : `Seller responded to a problem report: ${title}`,
    content: {
      locale: "en",
      preheader: reported ? "The payout is on hold until you resolve it." : "Review the report and resolve it.",
      title: reported ? "A buyer reported a problem" : "The seller responded",
      paragraphs: [
        reported
          ? "The order moved to disputed and the seller's payout is frozen. Review the report and photos, then release the payout or refund the buyer from the ops panel."
          : "The seller added a response to the problem report. Review it and resolve the dispute from the ops panel.",
        report.description,
      ],
      rows: [
        ["Order", orderReference(order.id)],
        ["Item", title],
        ["Reason", reasonLabel(report.reason, "en")],
        ["Total", money(order.total)],
      ],
      button: { label: "Open in ops", url: localePath("en", `/ops/orders/${order.id}`) },
    },
  });
}
