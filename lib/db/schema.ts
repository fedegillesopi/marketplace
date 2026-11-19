import { z } from "zod/v4";
import { ITEM_SIZES, LISTING_CONDITIONS, WEIGHT_BANDS } from "@/lib/marketplace";

export const listingFormSchema = z.object({
  title: z.string().min(3).max(100),
  description: z.string().min(10).max(5000),
  price: z.coerce.number().positive(),
  currency: z.literal("AED"),
  condition: z.enum(LISTING_CONDITIONS),
  category_id: z.string().uuid(),
  location: z.string().min(2).max(200).optional(),
  item_size: z.enum(ITEM_SIZES),
  weight_band: z.enum(WEIGHT_BANDS),
  pickup_address: z.string().trim().min(5).max(300),
  pickup_window: z.string().trim().max(100).optional(),
  status: z.enum(["draft", "active"]).default("active"),
});

export type ListingFormValues = z.infer<typeof listingFormSchema>;
