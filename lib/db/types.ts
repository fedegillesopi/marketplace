import type { OrderActorRole, OrderStatus } from "@/lib/orders/status";
import type { ProblemReason } from "@/lib/orders/problem-reports";
import type {
  DELIVERY_METHODS,
  DUBAI_AREAS,
  ITEM_SIZES,
  LISTING_CONDITIONS,
  SALE_FORMATS,
  WEIGHT_BANDS,
} from "@/lib/marketplace";

export type ListingStatus = "draft" | "active" | "reserved" | "sold" | "expired";
export type ListingCondition = (typeof LISTING_CONDITIONS)[number];
export type ItemSize = (typeof ITEM_SIZES)[number];
export type WeightBand = (typeof WEIGHT_BANDS)[number];
export type SaleFormat = (typeof SALE_FORMATS)[number];
export type Currency = "AED";
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];
export type DubaiArea = (typeof DUBAI_AREAS)[number];

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  address: string | null;
  stripe_account_id: string | null;
  stripe_customer_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  parent_id: string | null;
  created_at: string;
}

export interface Listing {
  id: string;
  user_id: string;
  category_id: string;
  title: string;
  description: string;
  price: number;
  currency: Currency;
  condition: ListingCondition;
  status: ListingStatus;
  location: string | null;
  item_size: ItemSize;
  weight_band: WeightBand;
  sale_format: SaleFormat;
  allows_local_pickup: boolean;
  created_at: string;
  updated_at: string;
}

export interface ListingImage {
  id: string;
  listing_id: string;
  url: string;
  order: number;
  created_at: string;
}

export interface Auction {
  id: string;
  listing_id: string;
  starting_price: number;
  current_price: number;
  has_reserve: boolean;
  reserve_met: boolean;
  bid_count: number;
  starts_at: string;
  ends_at: string;
  status: "live" | "ended" | "cancelled";
  result: "sold" | "no_bids" | "reserve_not_met" | "unpaid" | null;
  created_at: string;
}

export interface AuctionPosition {
  has_bid: boolean;
  leading: boolean;
  my_max: number | null;
  won: boolean;
}

export type ListingWithDetails = Listing & {
  category: Category | null;
  images: ListingImage[];
  auctions?: Auction[];
};

export function latestAuction(listing: { auctions?: Auction[] | null }): Auction | null {
  const auctions = listing.auctions ?? [];
  if (auctions.length === 0) return null;
  return [...auctions].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
}

export type OfferStatus = "pending" | "accepted" | "declined" | "countered" | "withdrawn" | "expired";

export interface Offer {
  id: string;
  conversation_id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  proposed_by: string;
  amount: number;
  status: OfferStatus;
  parent_offer_id: string | null;
  order_id: string | null;
  expires_at: string;
  responded_at: string | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  read_at: string | null;
}

export interface ConversationWithDetails extends Conversation {
  listing: {
    id: string;
    title: string;
    price: number;
    currency: Currency;
    image_url: string | null;
  };
  last_message: {
    content: string;
    created_at: string;
    sender_id: string;
  } | null;
  unread_count: number;
  other_user: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  };
}

export interface ListingPickup {
  listing_id: string;
  seller_id: string;
  address: string;
  pickup_window: string | null;
}

export interface Order {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  item_price: number;
  delivery_fee: number;
  fee_rate: number;
  platform_fee: number;
  seller_amount: number;
  total: number;
  currency: Currency;
  status: OrderStatus;
  source: "buy_now" | "auction" | "offer";
  second_chance: boolean;
  payment_due_at: string | null;
  delivery_method: DeliveryMethod | null;
  delivery_area: string | null;
  courier_pickup_at: string | null;
  courier_provider: "manual" | "quiqup" | "driver" | null;
  courier_tracking_url: string | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  stripe_charge_id: string | null;
  stripe_transfer_id: string | null;
  stripe_refund_id: string | null;
  paid_at: string | null;
  delivered_at: string | null;
  release_after: string | null;
  released_at: string | null;
  buyer_confirmed_at?: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderDelivery {
  order_id: string;
  buyer_id: string;
  method: DeliveryMethod;
  area: string | null;
  address: string | null;
  instructions: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  leave_at_door: boolean;
  quote_status: "auto" | "pending" | "quoted";
  handover_code: string;
  code_attempts: number;
  courier_reference: string | null;
  proof_photo_path: string | null;
  courier_order_id: string | null;
  courier_state: string | null;
  courier_state_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderProblemReport {
  id: string;
  order_id: string;
  buyer_id: string;
  seller_id: string;
  reason: ProblemReason;
  description: string;
  photo_paths: string[];
  status: "open" | "resolved";
  seller_response: string | null;
  seller_responded_at: string | null;
  resolution: "released" | "refunded" | null;
  resolution_note: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderEvent {
  id: string;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor_role: OrderActorRole;
  note: string | null;
  created_at: string;
}

export type OrderWithDetails = Order & {
  listing: { id: string; title: string; images: { url: string; order: number }[] } | null;
  buyer: { id: string; full_name: string | null } | null;
  seller: { id: string; full_name: string | null } | null;
};

export interface OrderRating {
  id: string;
  order_id: string;
  rater_id: string;
  ratee_id: string;
  rater_role: "buyer" | "seller";
  stars: number;
  comment: string | null;
  created_at: string;
}

export interface RatingSummary {
  average: number | null;
  count: number;
}

export interface PublicRating extends OrderRating {
  rater: { full_name: string | null } | null;
}
