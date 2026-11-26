import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Clock } from "lucide-react";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { redirect } from "@/i18n/navigation";
import { getMyOrder } from "@/lib/db/order-queries";
import { runPageMaintenance } from "@/lib/auctions/service";
import { canLeaveAtDoor } from "@/lib/marketplace";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DeliveryForm } from "@/components/delivery/delivery-form";
import type { ItemSize } from "@/lib/db/types";

type Props = { params: Promise<{ id: string }> };

export default async function CheckoutPage({ params }: Props) {
  const { id } = await params;
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return redirect({ href: "/auth/login", locale });

  await runPageMaintenance("orders");
  const result = await getMyOrder(id);
  if (!result || result.role !== "buyer") notFound();

  const { order, delivery } = result;
  if (order.status !== "awaiting_payment") {
    return redirect({ href: `/dashboard/orders/${order.id}`, locale });
  }

  const db = await createDbClient();
  const { data: listing } = await db
    .from("listings")
    .select("item_size, weight_band, allows_local_pickup")
    .eq("id", order.listing_id)
    .maybeSingle();
  if (!listing) notFound();

  const t = await getTranslations("delivery");
  const format = await getFormatter();
  const image = order.listing?.images
    ?.slice()
    .sort((a, b) => a.order - b.order)[0];

  return (
    <main className="container mx-auto max-w-2xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-bold text-text-primary">{t("checkoutTitle")}</h1>

      <div className="flex items-center gap-4">
        <div className="size-16 shrink-0 overflow-hidden rounded-1 bg-sand">
          {image && <img src={image.url} alt="" className="size-full object-cover" />}
        </div>
        <div className="min-w-0 space-y-1">
          <p className="truncate font-medium text-text-primary">{order.listing?.title}</p>
          {order.payment_due_at && (
            <p className="flex items-center gap-1 text-sm text-text-secondary">
              <Clock className="h-4 w-4" strokeWidth={1} />
              {t("holdUntil", {
                date: format.dateTime(new Date(order.payment_due_at), {
                  dateStyle: "medium",
                  timeStyle: "short",
                }),
              })}
            </p>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("method")}</CardTitle>
        </CardHeader>
        <CardContent>
          <DeliveryForm
            orderId={order.id}
            itemPrice={Number(order.item_price)}
            itemSize={listing.item_size as ItemSize}
            weightBand={listing.weight_band}
            allowsLocalPickup={Boolean(listing.allows_local_pickup)}
            leaveAtDoorAllowed={canLeaveAtDoor(Number(order.item_price))}
            currentDeliveryFee={Number(order.delivery_fee)}
            initial={delivery}
          />
        </CardContent>
      </Card>

      <p className="text-center text-xs text-text-secondary">{t("buyerProtection")}</p>
    </main>
  );
}
