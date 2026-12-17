import { NextResponse } from "next/server";
import { applyQuiqupEvent, verifyQuiqupSignature } from "@/lib/couriers/quiqup";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const valid = verifyQuiqupSignature(
    rawBody,
    request.headers.get("x-quiqup-timestamp"),
    request.headers.get("x-quiqup-signature"),
  );
  if (!valid) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  let event: { type?: string; action?: string; payload?: Record<string, unknown> };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const outcome = await applyQuiqupEvent(event.payload ?? {});
    return NextResponse.json({ received: true, outcome });
  } catch (err) {
    console.error("Quiqup webhook error:", err);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
