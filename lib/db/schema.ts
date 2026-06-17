import { z } from "zod/v4";

export const listingFormSchema = z.object({
  title: z.string().min(3).max(100),
  description: z.string().min(10).max(5000),
  price: z.coerce.number().positive(),
  currency: z.literal("AED"),
  condition: z.enum(["new", "used"]),
  category_id: z.string().uuid(),
  location: z.string().min(2).max(200).optional(),
  contact_email: z.string().email().optional(),
  contact_phone: z.string().optional(),
  status: z.enum(["draft", "active"]).default("active"),
});

export type ListingFormValues = z.infer<typeof listingFormSchema>;
