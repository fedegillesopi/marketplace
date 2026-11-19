import type { OrderActorRole, OrderStatus } from "@/lib/orders/status";
import type { ITEM_SIZES, LISTING_CONDITIONS, WEIGHT_BANDS } from "@/lib/marketplace";

export type ListingStatus = "draft" | "active" | "sold" | "expired";
export type ListingCondition = (typeof LISTING_CONDITIONS)[number];
export type ItemSize = (typeof ITEM_SIZES)[number];
export type WeightBand = (typeof WEIGHT_BANDS)[number];
export type Currency = "AED";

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

export type ListingWithDetails = Listing & {
  category: Category | null;
  images: ListingImage[];
};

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
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  stripe_charge_id: string | null;
  stripe_transfer_id: string | null;
  stripe_refund_id: string | null;
  paid_at: string | null;
  delivered_at: string | null;
  release_after: string | null;
  released_at: string | null;
  cancelled_at: string | null;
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
