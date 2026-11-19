import { z } from "zod/v4";
import {
  AUCTION_DURATION_DAYS,
  ITEM_SIZES,
  LISTING_CONDITIONS,
  SALE_FORMATS,
  WEIGHT_BANDS,
} from "@/lib/marketplace";

const optionalPositive = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined ? undefined : value,
  z.coerce.number().positive().optional(),
);

export const listingFormSchema = z
  .object({
    title: z.string().min(3).max(100),
    description: z.string().min(10).max(5000),
    sale_format: z.enum(SALE_FORMATS).default("buy_now"),
    price: optionalPositive,
    auction_starting_price: optionalPositive,
    auction_reserve_price: optionalPositive,
    auction_duration_days: z.coerce
      .number()
      .refine((days) =>
        (AUCTION_DURATION_DAYS as readonly number[]).includes(days),
      )
      .optional(),
    currency: z.literal("AED"),
    condition: z.enum(LISTING_CONDITIONS),
    category_id: z.string().uuid(),
    location: z.string().min(2).max(200).optional(),
    item_size: z.enum(ITEM_SIZES),
    weight_band: z.enum(WEIGHT_BANDS),
    pickup_address: z.string().trim().min(5).max(300),
    pickup_window: z.string().trim().max(100).optional(),
    allows_local_pickup: z.preprocess(
      (value) => value === true || value === "true",
      z.boolean(),
    ),
    status: z.enum(["draft", "active"]).default("active"),
  })
  .superRefine((data, ctx) => {
    const sellsNow = data.sale_format !== "auction";
    const hasAuction = data.sale_format !== "buy_now";

    if (sellsNow && !data.price) {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message: "Set a Buy it now price",
      });
    }
    if (hasAuction) {
      if (!data.auction_starting_price) {
        ctx.addIssue({
          code: "custom",
          path: ["auction_starting_price"],
          message: "Set a starting price",
        });
      }
      if (!data.auction_duration_days) {
        ctx.addIssue({
          code: "custom",
          path: ["auction_duration_days"],
          message: "Choose a duration",
        });
      }
      if (
        data.auction_reserve_price &&
        data.auction_starting_price &&
        data.auction_reserve_price <= data.auction_starting_price
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["auction_reserve_price"],
          message: "The reserve must be higher than the starting price",
        });
      }
    }
    if (
      data.sale_format === "both" &&
      data.price &&
      data.auction_starting_price &&
      data.price <= data.auction_starting_price
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message: "The Buy it now price must be higher than the starting price",
      });
    }
  });

export type ListingFormValues = z.infer<typeof listingFormSchema>;
