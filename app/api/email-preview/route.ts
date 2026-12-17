import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";

const AUTH_TEMPLATES = ["confirmation", "magic_link", "recovery", "email_change", "invite", "reauthentication"];

export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name") ?? "confirmation";
  const locale = searchParams.get("locale") === "ar" ? "ar" : "en";

  if (AUTH_TEMPLATES.includes(name)) {
    const file = await readFile(join(process.cwd(), "supabase", "templates", `${name}.html`), "utf8");
    const ar = file.split('{{ if eq .Data.locale "ar" }}')[1]?.split("{{ else }}")[0] ?? "";
    const en = file.split("{{ else }}")[1]?.split("{{ end }}")[0] ?? "";
    const html = (locale === "ar" ? ar : en)
      .replaceAll("{{ .ConfirmationURL }}", "https://uaeresell.com/auth/callback?code=example")
      .replaceAll("{{ .Token }}", "482913")
      .replaceAll("{{ .Email }}", "old@example.com")
      .replaceAll("{{ .NewEmail }}", "new@example.com");
    return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
  }

  if (name.startsWith("auction_")) {
    const { previewAuctionEmail } = await import("@/lib/email/auction-emails");
    const { renderEmail } = await import("@/lib/email/layout");
    const built = previewAuctionEmail(name, locale);
    if (!built) return NextResponse.json({ error: "No email for this event" }, { status: 404 });
    return new NextResponse(renderEmail(built.content), { headers: { "content-type": "text/html; charset=utf-8" } });
  }

  const match = name.match(/^order_([a-z_]+)_(buyer|seller)$/);
  if (match) {
    const { previewOrderEmail } = await import("@/lib/email/order-emails");
    const { renderEmail } = await import("@/lib/email/layout");
    const now = Date.now();
    const order = {
      id: "3f2a9c1e-0000-4000-8000-000000000000",
      listing_id: "l",
      buyer_id: "b",
      seller_id: "s",
      item_price: 450,
      delivery_fee: 35,
      fee_rate: 0.09,
      platform_fee: 40.5,
      seller_amount: 409.5,
      total: 485,
      currency: "AED",
      status: match[1],
      source: "auction",
      second_chance: searchParams.get("second_chance") === "1",
      payment_due_at: new Date(now + 86_400_000).toISOString(),
      delivery_method: "courier",
      delivery_area: "jlt",
      courier_pickup_at: new Date(now + 3_600_000 * 20).toISOString(),
      release_after: new Date(now + 86_400_000 * 2).toISOString(),
      listing: { title: "IKEA Poäng armchair, oak and beige" },
    } as unknown as Parameters<typeof previewOrderEmail>[0];
    const built = previewOrderEmail(order, match[1] as never, match[2] as "buyer" | "seller", locale);
    if (!built) return NextResponse.json({ error: "No email for this event" }, { status: 404 });
    return new NextResponse(renderEmail(built.content), { headers: { "content-type": "text/html; charset=utf-8" } });
  }

  return NextResponse.json({ error: "Unknown template" }, { status: 404 });
}
