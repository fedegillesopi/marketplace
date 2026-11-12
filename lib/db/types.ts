export type ListingStatus = "draft" | "active" | "sold" | "expired";
export type ListingCondition = "new" | "used";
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
  contact_email: string | null;
  contact_phone: string | null;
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

export type TransactionStatus = "pending" | "succeeded" | "failed" | "refunded";

export interface Transaction {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  amount: number;
  platform_fee: number;
  seller_amount: number;
  currency: Currency;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  stripe_transfer_id: string | null;
  status: TransactionStatus;
  created_at: string;
  updated_at: string;
}

export type TransactionWithDetails = Transaction & {
  listing: {
    id: string;
    title: string;
    images: { url: string }[];
  } | null;
  buyer: {
    id: string;
    full_name: string | null;
  } | null;
  seller: {
    id: string;
    full_name: string | null;
  } | null;
};
