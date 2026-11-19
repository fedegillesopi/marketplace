-- The chat functions from 009 are SECURITY DEFINER and trusted the
-- current_user_id argument, so any caller could pass another user's id
-- and read their conversations. They now only answer for auth.uid(),
-- pin search_path, and are callable by signed-in users only.
-- Signatures are unchanged, so the app needs no change.

-- Returns all conversations for a user with listing details, last message, unread count, and other user profile
CREATE OR REPLACE FUNCTION get_conversations(current_user_id UUID)
RETURNS TABLE(
  id UUID,
  listing_id UUID,
  buyer_id UUID,
  seller_id UUID,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  listing_title TEXT,
  listing_price NUMERIC,
  listing_currency TEXT,
  listing_image_url TEXT,
  last_message_content TEXT,
  last_message_created_at TIMESTAMPTZ,
  last_message_sender_id UUID,
  unread_count BIGINT,
  other_user_id UUID,
  other_user_full_name TEXT,
  other_user_avatar_url TEXT
) LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_user_id IS DISTINCT FROM auth.uid() THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.listing_id,
    c.buyer_id,
    c.seller_id,
    c.created_at,
    c.updated_at,
    l.title,
    l.price,
    l.currency,
    (SELECT li.url FROM listing_images li WHERE li.listing_id = l.id ORDER BY li."order" ASC LIMIT 1),
    lm.content,
    lm.created_at,
    lm.sender_id,
    (SELECT COUNT(*)::BIGINT FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != current_user_id AND m.read_at IS NULL),
    CASE WHEN c.buyer_id = current_user_id THEN c.seller_id ELSE c.buyer_id END,
    CASE WHEN c.buyer_id = current_user_id THEN s.full_name ELSE b.full_name END,
    CASE WHEN c.buyer_id = current_user_id THEN s.avatar_url ELSE b.avatar_url END
  FROM conversations c
  JOIN listings l ON c.listing_id = l.id
  LEFT JOIN profiles b ON c.buyer_id = b.id
  LEFT JOIN profiles s ON c.seller_id = s.id
  LEFT JOIN LATERAL (
    SELECT m.content, m.created_at, m.sender_id
    FROM messages m
    WHERE m.conversation_id = c.id
    ORDER BY m.created_at DESC
    LIMIT 1
  ) lm ON true
  WHERE c.buyer_id = current_user_id OR c.seller_id = current_user_id
  ORDER BY c.updated_at DESC;
END;
$$;

-- Returns details for a single conversation
CREATE OR REPLACE FUNCTION get_conversation_details(conversation_id UUID, current_user_id UUID)
RETURNS TABLE(
  id UUID,
  listing_id UUID,
  buyer_id UUID,
  seller_id UUID,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  listing_title TEXT,
  listing_price NUMERIC,
  listing_currency TEXT,
  listing_image_url TEXT,
  last_message_content TEXT,
  last_message_created_at TIMESTAMPTZ,
  last_message_sender_id UUID,
  unread_count BIGINT,
  other_user_id UUID,
  other_user_full_name TEXT,
  other_user_avatar_url TEXT
) LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_user_id IS DISTINCT FROM auth.uid() THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.listing_id,
    c.buyer_id,
    c.seller_id,
    c.created_at,
    c.updated_at,
    l.title,
    l.price,
    l.currency,
    (SELECT li.url FROM listing_images li WHERE li.listing_id = l.id ORDER BY li."order" ASC LIMIT 1),
    lm.content,
    lm.created_at,
    lm.sender_id,
    (SELECT COUNT(*)::BIGINT FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != current_user_id AND m.read_at IS NULL),
    CASE WHEN c.buyer_id = current_user_id THEN c.seller_id ELSE c.buyer_id END,
    CASE WHEN c.buyer_id = current_user_id THEN s.full_name ELSE b.full_name END,
    CASE WHEN c.buyer_id = current_user_id THEN s.avatar_url ELSE b.avatar_url END
  FROM conversations c
  JOIN listings l ON c.listing_id = l.id
  LEFT JOIN profiles b ON c.buyer_id = b.id
  LEFT JOIN profiles s ON c.seller_id = s.id
  LEFT JOIN LATERAL (
    SELECT m.content, m.created_at, m.sender_id
    FROM messages m
    WHERE m.conversation_id = c.id
    ORDER BY m.created_at DESC
    LIMIT 1
  ) lm ON true
  WHERE c.id = conversation_id
  AND (c.buyer_id = current_user_id OR c.seller_id = current_user_id);
END;
$$;

-- Returns unread count for a user
CREATE OR REPLACE FUNCTION get_unread_count(current_user_id UUID)
RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  total BIGINT;
BEGIN
  IF current_user_id IS DISTINCT FROM auth.uid() THEN
    RETURN 0;
  END IF;

  SELECT COUNT(*) INTO total
  FROM messages m
  JOIN conversations c ON m.conversation_id = c.id
  WHERE (c.buyer_id = current_user_id OR c.seller_id = current_user_id)
    AND m.sender_id != current_user_id
    AND m.read_at IS NULL;
  RETURN total;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_conversations(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION get_conversation_details(UUID, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION get_unread_count(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION get_conversations(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_conversation_details(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_unread_count(UUID) TO authenticated;
