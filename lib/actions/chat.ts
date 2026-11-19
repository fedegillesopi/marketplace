"use server";

import { revalidatePath } from "next/cache";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

export async function getOrCreateConversation(listingId: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const db = await createDbClient();

  const { data: listing } = await db
    .from("listings")
    .select("user_id")
    .eq("id", listingId)
    .single();

  if (!listing) return { error: "Listing not found" };

  if (listing.user_id === user.id) {
    return { error: "You cannot start a conversation with yourself" };
  }

  const { data: existing } = await db
    .from("conversations")
    .select("id")
    .eq("listing_id", listingId)
    .eq("buyer_id", user.id)
    .maybeSingle();

  if (existing) {
    return { conversationId: existing.id };
  }

  const { data: conversation, error } = await db
    .from("conversations")
    .insert({
      listing_id: listingId,
      buyer_id: user.id,
      seller_id: listing.user_id,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };
  return { conversationId: conversation.id };
}

export async function sendMessage(
  conversationId: string,
  content: string,
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  if (!content.trim()) return { error: "Message cannot be empty" };
  if (content.length > 2000) return { error: "Messages can be up to 2000 characters" };

  if (!checkRateLimit(`sendMessage:${user.id}`, 30, 60000)) {
    return { error: "Too many messages. Please slow down." };
  }

  const db = await createDbClient();

  const { error: msgError } = await db.from("messages").insert({
    conversation_id: conversationId,
    sender_id: user.id,
    content: content.trim(),
  });

  if (msgError) return { error: msgError.message };

  await db
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conversationId);

  revalidatePath(`/profile/chats/${conversationId}`);
  return { success: true };
}

export async function markAsRead(conversationId: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  const db = await createDbClient();

  await db
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .neq("sender_id", user.id)
    .is("read_at", null);
}

export async function fetchUnreadCount() {
  const { getUnreadCount } = await import("@/lib/db/chat-queries");
  return getUnreadCount();
}

export async function getMessagesAction(conversationId: string) {
  const { getMessages } = await import("@/lib/db/chat-queries");
  return getMessages(conversationId);
}
