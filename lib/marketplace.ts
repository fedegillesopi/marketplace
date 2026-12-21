export const PLATFORM_FEE_RATE = 0.09;

export const PAYOUT_HOLD_HOURS = 48;
export const NEW_SELLER_PAYOUT_HOLD_HOURS = 72;
export const NEW_SELLER_SALES_THRESHOLD = 3;

export const LEAVE_AT_DOOR_MAX_AED = 500;

export const CHECKOUT_SESSION_MINUTES = 30;

export const DELIVERY_METHODS = ["courier", "local_pickup"] as const;
export const DELIVERY_FLAT_FEES_AED = { small: 25, medium: 35, large: 60 } as const;
export const MANUAL_QUOTE_WEIGHT_BANDS = ["over_50kg"] as const;
export const HANDOVER_CODE_MAX_ATTEMPTS = 5;
export const DRIVER_SHARE_RATE = 0.8;
export const DRIVER_MAX_ACTIVE_JOBS = 3;
export const QUOTE_RESPONSE_HOURS = 24;
export const PAYMENT_DEADLINE_MAX_HOURS = 72;

export const DUBAI_AREAS = [
  "al_barsha",
  "al_furjan",
  "al_garhoud",
  "al_karama",
  "al_nahda",
  "al_quoz",
  "al_qusais",
  "arabian_ranches",
  "bur_dubai",
  "business_bay",
  "deira",
  "difc",
  "discovery_gardens",
  "downtown_dubai",
  "dubai_hills",
  "dubai_marina",
  "dubai_silicon_oasis",
  "dubai_south",
  "international_city",
  "jbr",
  "jlt",
  "jumeirah",
  "jvc",
  "mirdif",
  "motor_city",
  "palm_jumeirah",
  "sports_city",
  "town_square",
  "other",
] as const;

export type DeliveryQuote =
  | { kind: "free" }
  | { kind: "flat"; fee: number }
  | { kind: "manual" };

export function quoteDelivery(input: {
  method: (typeof DELIVERY_METHODS)[number];
  area?: string | null;
  itemSize: keyof typeof DELIVERY_FLAT_FEES_AED;
  weightBand: string;
}): DeliveryQuote {
  if (input.method === "local_pickup") return { kind: "free" };
  if (
    input.area === "other" ||
    (MANUAL_QUOTE_WEIGHT_BANDS as readonly string[]).includes(input.weightBand)
  ) {
    return { kind: "manual" };
  }
  return { kind: "flat", fee: DELIVERY_FLAT_FEES_AED[input.itemSize] };
}

export function canLeaveAtDoor(itemPrice: number): boolean {
  return itemPrice <= LEAVE_AT_DOOR_MAX_AED;
}

export const MAX_LISTING_IMAGES = 8;

export const LISTING_CONDITIONS = ["new", "like_new", "good", "fair"] as const;
export const ITEM_SIZES = ["small", "medium", "large"] as const;
export const WEIGHT_BANDS = [
  "under_5kg",
  "5_to_20kg",
  "20_to_50kg",
  "over_50kg",
] as const;

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateFees(
  price: number,
  rate: number = PLATFORM_FEE_RATE,
  deliveryFee: number = 0,
) {
  const itemPrice = roundMoney(price);
  const platformFee = roundMoney(itemPrice * rate);
  const delivery = roundMoney(deliveryFee);
  return {
    itemPrice,
    platformFee,
    sellerAmount: roundMoney(itemPrice - platformFee),
    deliveryFee: delivery,
    total: roundMoney(itemPrice + delivery),
    rate,
  };
}

export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

export const SALE_FORMATS = ["buy_now", "auction", "both"] as const;
export const AUCTION_DURATION_DAYS = [3, 5, 7] as const;
export const AUCTION_PAYMENT_HOURS = 24;
export const OFFER_EXPIRY_HOURS = 48;
export const OFFER_PAYMENT_HOURS = 24;
export const AUCTION_EXTEND_MINUTES = 2;
export const MAX_BID_AED = 10_000_000;
export const STRIKE_RESTRICTION_THRESHOLD = 3;
export const STRIKE_WINDOW_DAYS = 180;

export function bidIncrement(price: number): number {
  if (price < 100) return 5;
  if (price < 500) return 10;
  if (price < 1000) return 25;
  if (price < 5000) return 50;
  return 100;
}

export const SHOWCASE_CATEGORIES = [
  { slug: "electronics", key: "electronics" },
  { slug: "fashion", key: "fashion" },
  { slug: "home-garden", key: "home_garden" },
  { slug: "vehicles", key: "vehicles" },
] as const;
