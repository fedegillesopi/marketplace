import Stripe from "stripe";

let _stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (!_stripe) {
    _stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      typescript: true,
    });
  }
  return _stripe;
}


export const STRIPE_PLATFORM = "uae_resell";
export const STRIPE_STATEMENT_SUFFIX = "UAE RESELL";

export function platformMetadata(
  extra: Record<string, string | null | undefined> = {},
): Record<string, string> {
  const metadata: Record<string, string> = { platform: STRIPE_PLATFORM };
  for (const [key, value] of Object.entries(extra)) {
    if (value) metadata[key] = value;
  }
  return metadata;
}

export function orderReference(orderId: string): string {
  return `UAE-${orderId.slice(0, 8).toUpperCase()}`;
}
