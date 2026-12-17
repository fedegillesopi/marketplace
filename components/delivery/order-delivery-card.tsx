import { getFormatter, getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HandoverCodeForm } from "./handover-code-form";
import type { ListingPickup, Order, OrderDelivery } from "@/lib/db/types";

type Props = {
  order: Order;
  role: "buyer" | "seller";
  delivery: OrderDelivery | null;
  pickup: ListingPickup | null;
  proofPhotoUrl: string | null;
};

const HANDOVER_OPEN = ["paid", "awaiting_pickup"];
const CODE_VISIBLE = ["paid", "awaiting_pickup", "picked_up", "out_for_delivery", "delivery_failed"];

export async function OrderDeliveryCard({ order, role, delivery, pickup, proofPhotoUrl }: Props) {
  if (!order.delivery_method || order.status === "awaiting_payment") return null;

  const t = await getTranslations("delivery");
  const at = await getTranslations("delivery.areas");
  const format = await getFormatter();
  const isPickup = order.delivery_method === "local_pickup";
  const showCode =
    role === "buyer" &&
    delivery &&
    CODE_VISIBLE.includes(order.status) &&
    !(delivery.method === "courier" && delivery.leave_at_door);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          {isPickup ? t("localPickup") : t("courier")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-text-primary">
        {!isPickup && order.delivery_area && (
          <p>
            {t("area")}: {at(order.delivery_area)}
          </p>
        )}

        {role === "buyer" && delivery?.method === "courier" && (
          <div className="space-y-1">
            <p>{delivery.address}</p>
            {delivery.instructions && (
              <p className="text-text-secondary">{delivery.instructions}</p>
            )}
            <p className="text-text-secondary">
              {delivery.recipient_name} · <span dir="ltr">{delivery.recipient_phone}</span>
            </p>
            {delivery.leave_at_door && <p>{t("leaveAtDoorChosen")}</p>}
          </div>
        )}

        {!isPickup && (
          <p className="text-text-secondary">
            {order.courier_pickup_at
              ? t("courierPickupAt", {
                  date: format.dateTime(new Date(order.courier_pickup_at), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
                })
              : role === "seller"
                ? t("courierToBeScheduledSeller")
                : t("courierToBeScheduledBuyer")}
          </p>
        )}

        {!isPickup && order.courier_tracking_url && (
          <a
            href={order.courier_tracking_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block font-medium text-primary-main underline"
          >
            {t("trackDelivery")}
          </a>
        )}

        {isPickup && role === "buyer" && (
          <div className="space-y-1">
            {pickup ? (
              <>
                <p>{t("pickupAt")}: {pickup.address}</p>
                {pickup.pickup_window && (
                  <p className="text-text-secondary">{pickup.pickup_window}</p>
                )}
              </>
            ) : (
              <p className="text-text-secondary">{t("pickupAddressAfterPayment")}</p>
            )}
          </div>
        )}

        {isPickup && role === "seller" && <p className="text-text-secondary">{t("sellerPickupInfo")}</p>}

        {showCode && (
          <div className="rounded-2 bg-primary-light p-3">
            <p className="text-xs text-text-secondary">
              {isPickup ? t("codeForSeller") : t("codeForCourier")}
            </p>
            <p className="text-2xl font-semibold tracking-widest text-primary-dark" dir="ltr">
              {delivery.handover_code}
            </p>
          </div>
        )}

        {isPickup && role === "seller" && HANDOVER_OPEN.includes(order.status) && (
          <HandoverCodeForm orderId={order.id} />
        )}

        {role === "buyer" && proofPhotoUrl && (
          <div className="space-y-1">
            <p className="text-text-secondary">{t("proofPhoto")}</p>
            <img src={proofPhotoUrl} alt={t("proofPhoto")} className="max-h-64 rounded-2 object-cover" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
