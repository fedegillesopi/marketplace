"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { submitOrderRating } from "@/lib/ratings/service";
import { RATING_COMMENT_MAX, type RatingError } from "@/lib/ratings/rules";

const ratingSchema = z.object({
  orderId: z.string().uuid(),
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(RATING_COMMENT_MAX).optional(),
});

export async function rateOrder(input: {
  orderId: string;
  stars: number;
  comment?: string;
}): Promise<{ ok: true } | { ok: false; error: RatingError }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "unauthorized" };

  if (!(await checkRateLimit(`rate-order:${user.id}`, 10, 60000))) {
    return { ok: false, error: "rate_limited" };
  }

  const parsed = ratingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const result = await submitOrderRating({
    orderId: parsed.data.orderId,
    userId: user.id,
    stars: parsed.data.stars,
    comment: parsed.data.comment ? parsed.data.comment : null,
  });

  if (result.ok) {
    revalidatePath(`/dashboard/orders/${parsed.data.orderId}`);
  }
  return result;
}
