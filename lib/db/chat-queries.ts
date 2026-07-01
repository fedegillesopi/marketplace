import { createClient, createDbClient } from "@/lib/supabase/server";
import type { ConversationWithDetails, Message } from "./types";

type ConversationRow = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  created_at: string;
  updated_at: string;
  listing_title: string;
  listing_price: number;
  listing_currency: string;
  listing_image_url: string | null;
  last_message_content: string | null;
  last_message_created_at: string | null;
  last_message_sender_id: string | null;
  unread_count: number;
  other_user_id: string;
  other_user_full_name: string | null;
  other_user_avatar_url: string | null;
};

function mapConversation(row: ConversationRow): ConversationWithDetails {
  return {
    id: row.id,
    listing_id: row.listing_id,
    buyer_id: row.buyer_id,
    seller_id: row.seller_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    listing: {
      id: row.listing_id,
      title: row.listing_title,
      price: row.listing_price,
      currency: row.listing_currency as "AED",
      image_url: row.listing_image_url,
    },
    last_message: row.last_message_content
      ? {
          content: row.last_message_content,
          created_at: row.last_message_created_at!,
          sender_id: row.last_message_sender_id!,
        }
      : null,
    unread_count: row.unread_count,
    other_user: {
      id: row.other_user_id,
      full_name: row.other_user_full_name,
      avatar_url: row.other_user_avatar_url,
    },
  };
}

export async function getConversations(): Promise<ConversationWithDetails[]> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const db = await createDbClient();

  const { data, error } = await db.rpc("get_conversations", {
    current_user_id: user.id,
  });

  if (error) {
    console.error("getConversations error:", error);
    return [];
  }

  return ((data as ConversationRow[]) || []).map(mapConversation);
}

export async function getConversation(
  conversationId: string,
): Promise<ConversationWithDetails | null> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const db = await createDbClient();

  const { data, error } = await db.rpc("get_conversation_details", {
    conversation_id: conversationId,
    current_user_id: user.id,
  });

  if (error) {
    console.error("getConversation error:", JSON.stringify(error));
    return null;
  }

  const rows = data as ConversationRow[] | null;
  return rows?.[0] ? mapConversation(rows[0]) : null;
}

export async function getMessages(
  conversationId: string,
): Promise<Message[]> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const db = await createDbClient();

  const { data, error } = await db
    .from("messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("getMessages error:", error);
    return [];
  }

  return (data || []) as Message[];
}

export async function getUnreadCount(): Promise<number> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return 0;

  const db = await createDbClient();

  const { data, error } = await db.rpc("get_unread_count", {
    current_user_id: user.id,
  });

  if (error) {
    console.error("getUnreadCount error:", error);
    return 0;
  }

  return (data as number) || 0;
}
