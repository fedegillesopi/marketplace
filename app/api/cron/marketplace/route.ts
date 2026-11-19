import { NextResponse } from "next/server";
import { runMarketplaceMaintenance } from "@/lib/auctions/service";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await runMarketplaceMaintenance();
  return NextResponse.json(result);
}
