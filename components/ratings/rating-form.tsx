"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { rateOrder } from "@/lib/actions/ratings";
import { RATING_COMMENT_MAX } from "@/lib/ratings/rules";
import { cn } from "@/lib/utils";

export function RatingForm({ orderId }: { orderId: string }) {
  const t = useTranslations("ratings");
  const router = useRouter();
  const [stars, setStars] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState(false);
  const shown = hover || stars;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (stars < 1 || pending) return;
    setPending(true);
    const result = await rateOrder({ orderId, stars, comment: comment.trim() || undefined });
    setPending(false);
    if (!result.ok) {
      toast.error(t(`errors.${result.error}`));
      return;
    }
    toast.success(t("thanks"));
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm text-text-secondary">{t("pickStars")}</legend>
        <div className="flex gap-1" role="radiogroup" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={stars === n}
              aria-label={t("starsLabel", { count: n })}
              onClick={() => setStars(n)}
              onMouseEnter={() => setHover(n)}
              className="rounded-1 p-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary-main"
            >
              <Star
                strokeWidth={1}
                className={cn(
                  "size-7 transition-colors",
                  n <= shown ? "fill-current text-primary-main" : "text-sand-line",
                )}
              />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2">
        <Label htmlFor={`rating-comment-${orderId}`}>{t("commentLabel")}</Label>
        <Textarea
          id={`rating-comment-${orderId}`}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={RATING_COMMENT_MAX}
          placeholder={t("commentPlaceholder")}
          rows={3}
        />
        <p className="text-end text-xs text-text-secondary">
          {comment.length}/{RATING_COMMENT_MAX}
        </p>
      </div>
      <Button type="submit" disabled={stars < 1 || pending} className="gap-2">
        {pending && <Loader2 className="size-4 animate-spin" />}
        {pending ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
