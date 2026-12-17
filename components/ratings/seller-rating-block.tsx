import { getFormatter, getTranslations } from "next-intl/server";
import { UserRound } from "lucide-react";
import { getRecentRatings, getSellerName, getUserRatingSummary } from "@/lib/db/rating-queries";
import { StarRating } from "./star-rating";

export async function SellerRatingBlock({ sellerId }: { sellerId: string }) {
  const [t, format, name, summary, recent] = await Promise.all([
    getTranslations("ratings"),
    getFormatter(),
    getSellerName(sellerId),
    getUserRatingSummary(sellerId),
    getRecentRatings(sellerId, 5),
  ]);

  return (
    <section className="space-y-4 rounded-2 border border-sand-line bg-others-white p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary-main">
          <UserRound className="size-5" strokeWidth={1} />
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs text-text-secondary">{t("seller")}</p>
          <p className="truncate font-medium text-text-primary">{name ?? t("anonymous")}</p>
          {summary.count > 0 && summary.average !== null ? (
            <p className="flex flex-wrap items-center gap-2 text-sm text-text-secondary">
              <StarRating value={summary.average} label={t("average", { average: summary.average })} />
              <span>
                {format.number(summary.average, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                {" · "}
                {t("count", { count: summary.count })}
              </span>
            </p>
          ) : (
            <p className="text-sm text-text-secondary">{t("noRatings")}</p>
          )}
        </div>
      </div>

      {recent.length > 0 && (
        <div className="space-y-3 border-t border-sand-line pt-3">
          <h2 className="text-sm font-semibold text-text-primary">{t("recentReviews")}</h2>
          <ul className="space-y-3">
            {recent.map((rating) => (
              <li key={rating.id} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StarRating value={rating.stars} label={t("starsLabel", { count: rating.stars })} />
                  <span className="text-xs text-text-secondary">
                    {rating.rater?.full_name ?? t("anonymous")}
                    {" · "}
                    {format.dateTime(new Date(rating.created_at), { dateStyle: "medium" })}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-text-primary">{rating.comment}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
