import { getFormatter, getTranslations } from "next-intl/server";
import type { Order, OrderRating } from "@/lib/db/types";
import { getOrderRatings } from "@/lib/db/rating-queries";
import { orderCompletedAt } from "@/lib/ratings/service";
import { isRatingOpen, ratingDeadline } from "@/lib/ratings/rules";
import { StarRating } from "./star-rating";
import { RatingForm } from "./rating-form";

export async function OrderRatingCard({
  order,
  role,
  userId,
}: {
  order: Order;
  role: "buyer" | "seller";
  userId: string;
}) {
  if (order.status !== "completed") return null;

  const [t, format, ratings, completedAt] = await Promise.all([
    getTranslations("ratings"),
    getFormatter(),
    getOrderRatings(order.id),
    orderCompletedAt(order),
  ]);

  const given = ratings.find((r) => r.rater_id === userId) ?? null;
  const received = ratings.find((r) => r.ratee_id === userId) ?? null;
  const open = isRatingOpen(completedAt);

  const renderRating = (rating: OrderRating) => (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <StarRating value={rating.stars} label={t("starsLabel", { count: rating.stars })} />
        <span className="text-xs text-text-secondary">
          {format.dateTime(new Date(rating.created_at), { dateStyle: "medium" })}
        </span>
      </div>
      {rating.comment && (
        <p className="whitespace-pre-wrap text-sm text-text-primary">{rating.comment}</p>
      )}
    </div>
  );

  return (
    <section className="space-y-5 rounded-2 border border-sand-line bg-others-white p-6">
      <h2 className="text-lg font-semibold text-text-primary">{t("title")}</h2>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-text-primary">
          {role === "buyer" ? t("rateSeller") : t("rateBuyer")}
        </h3>
        {given ? (
          renderRating(given)
        ) : open && completedAt ? (
          <div className="space-y-3">
            <p className="text-sm text-text-secondary">
              {t("rateDescription")}{" "}
              {t("closesOn", {
                date: format.dateTime(ratingDeadline(completedAt), { dateStyle: "medium" }),
              })}
            </p>
            <RatingForm orderId={order.id} />
          </div>
        ) : (
          <p className="text-sm text-text-secondary">{t("windowClosed")}</p>
        )}
      </div>

      <div className="space-y-2 border-t border-sand-line pt-4">
        <h3 className="text-sm font-semibold text-text-primary">
          {role === "buyer" ? t("receivedFromSeller") : t("receivedFromBuyer")}
        </h3>
        {received ? (
          renderRating(received)
        ) : (
          <p className="text-sm text-text-secondary">{t("notYetReceived")}</p>
        )}
      </div>
    </section>
  );
}
