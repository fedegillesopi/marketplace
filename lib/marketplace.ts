export const PLATFORM_FEE_RATE = 0.09;

export const PAYOUT_HOLD_HOURS = 48;
export const NEW_SELLER_PAYOUT_HOLD_HOURS = 72;
export const NEW_SELLER_SALES_THRESHOLD = 3;

export const LEAVE_AT_DOOR_MAX_AED = 500;

export const CHECKOUT_SESSION_MINUTES = 30;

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

export function calculateFees(price: number, rate: number = PLATFORM_FEE_RATE) {
  const itemPrice = roundMoney(price);
  const platformFee = roundMoney(itemPrice * rate);
  return {
    itemPrice,
    platformFee,
    sellerAmount: roundMoney(itemPrice - platformFee),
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

export function bidIncrement(price: number): number {
  if (price < 100) return 5;
  if (price < 500) return 10;
  if (price < 1000) return 25;
  if (price < 5000) return 50;
  return 100;
}
