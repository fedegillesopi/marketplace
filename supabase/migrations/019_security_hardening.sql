-- Security hardening from the December 2026 audit.
-- Idempotent: safe to run more than once.

-- 1. Conversations: the seller must be the listing's owner -----------------
DROP POLICY IF EXISTS "Buyers can create conversations" ON conversations;
CREATE POLICY "Buyers can create conversations"
  ON conversations FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = buyer_id
    AND buyer_id <> seller_id
    AND EXISTS (
      SELECT 1 FROM listings l
      WHERE l.id = listing_id
        AND l.user_id = seller_id
        AND l.status <> 'draft'
    )
  );

-- 2. Profiles: only public columns are readable; phone, address and Stripe
--    ids are read by the server with the service role --------------------
REVOKE SELECT ON profiles FROM anon, authenticated;
GRANT SELECT (id, full_name, avatar_url, created_at, updated_at)
  ON profiles TO anon, authenticated;

-- 3. Profiles: users can only edit their own personal fields --------------
REVOKE UPDATE ON profiles FROM anon, authenticated;
GRANT UPDATE (full_name, phone, avatar_url, address, updated_at)
  ON profiles TO authenticated;
REVOKE INSERT, DELETE ON profiles FROM anon, authenticated;

-- 2b. Stop using the email as the public name, and clean up existing rows --
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''));
  RETURN NEW;
END;
$$;

UPDATE profiles p
SET full_name = NULLIF(trim(u.raw_user_meta_data ->> 'full_name'), '')
FROM auth.users u
WHERE u.id = p.id
  AND p.full_name IS NOT NULL
  AND lower(p.full_name) = lower(u.email);

-- 4. Messages: participants can only mark the other side's messages read --
REVOKE UPDATE ON messages FROM anon, authenticated;
GRANT UPDATE (read_at) ON messages TO authenticated;

DROP POLICY IF EXISTS "Users can mark messages as read" ON messages;
CREATE POLICY "Users can mark messages as read"
  ON messages FOR UPDATE
  TO authenticated
  USING (
    sender_id <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = conversation_id
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  )
  WITH CHECK (sender_id <> auth.uid());

-- 5. Listings: status, price and format rules enforced in the database ----
CREATE OR REPLACE FUNCTION guard_listing_user_writes()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Only end users are restricted; the service role (orders, auctions) is not.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('draft', 'active') THEN
      RAISE EXCEPTION 'New listings must be draft or active';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status IN ('reserved', 'sold') OR NEW.status IN ('reserved', 'sold') THEN
      RAISE EXCEPTION 'This listing status can only be changed by the platform';
    END IF;
  END IF;

  IF OLD.status IN ('reserved', 'sold')
     AND (NEW.price IS DISTINCT FROM OLD.price
          OR NEW.sale_format IS DISTINCT FROM OLD.sale_format
          OR NEW.item_size IS DISTINCT FROM OLD.item_size
          OR NEW.weight_band IS DISTINCT FROM OLD.weight_band) THEN
    RAISE EXCEPTION 'A reserved or sold listing cannot be edited';
  END IF;

  IF (NEW.price IS DISTINCT FROM OLD.price OR NEW.sale_format IS DISTINCT FROM OLD.sale_format)
     AND EXISTS (
       SELECT 1 FROM auctions a
       WHERE a.listing_id = OLD.id AND a.status = 'live' AND a.bid_count > 0
     ) THEN
    RAISE EXCEPTION 'Price and format cannot change while the auction has bids';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_listing_user_writes ON listings;
CREATE TRIGGER guard_listing_user_writes
  BEFORE INSERT OR UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION guard_listing_user_writes();
