-- Phase 4: auctions with automatic (proxy) bidding, offers inside chat,
-- strikes for buyers who do not pay, payment deadlines on orders and
-- Realtime for chat, offers and auctions.

-- Listings: selling format and the reserved status ------------------------
ALTER TABLE listings ADD COLUMN IF NOT EXISTS sale_format TEXT NOT NULL DEFAULT 'buy_now';
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_sale_format_check;
ALTER TABLE listings
  ADD CONSTRAINT listings_sale_format_check
  CHECK (sale_format IN ('buy_now', 'auction', 'both'));

ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_status_check;
ALTER TABLE listings
  ADD CONSTRAINT listings_status_check
  CHECK (status IN ('draft', 'active', 'reserved', 'sold', 'expired'));

-- Orders: where the price came from and when payment is due ---------------
ALTER TABLE orders ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'buy_now';
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_source_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_source_check
  CHECK (source IN ('buy_now', 'auction', 'offer'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_due_at TIMESTAMPTZ;

-- Auctions (public part) ---------------------------------------------------
CREATE TABLE IF NOT EXISTS auctions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  starting_price NUMERIC(12, 2) NOT NULL CHECK (starting_price > 0),
  current_price NUMERIC(12, 2) NOT NULL CHECK (current_price > 0),
  has_reserve BOOLEAN NOT NULL DEFAULT false,
  reserve_met BOOLEAN NOT NULL DEFAULT true,
  bid_count INTEGER NOT NULL DEFAULT 0 CHECK (bid_count >= 0),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'ended', 'cancelled')),
  result TEXT CHECK (result IN ('sold', 'no_bids', 'reserve_not_met', 'unpaid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS auctions_one_live_per_listing
  ON auctions (listing_id) WHERE status = 'live';
CREATE INDEX IF NOT EXISTS auctions_listing_id_idx ON auctions (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS auctions_live_ends_at_idx ON auctions (ends_at) WHERE status = 'live';

ALTER TABLE auctions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view auctions" ON auctions;
CREATE POLICY "Anyone can view auctions"
  ON auctions FOR SELECT
  USING (true);

CREATE OR REPLACE TRIGGER auctions_updated_at
  BEFORE UPDATE ON auctions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- Auctions (private part: reserve, leader and winner) -----------------------
CREATE TABLE IF NOT EXISTS auction_private (
  auction_id UUID PRIMARY KEY REFERENCES auctions(id) ON DELETE CASCADE,
  reserve_price NUMERIC(12, 2) CHECK (reserve_price > 0),
  leader_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  leader_max NUMERIC(12, 2),
  winner_id UUID REFERENCES profiles(id) ON DELETE SET NULL
);

ALTER TABLE auction_private ENABLE ROW LEVEL SECURITY;

-- Bids ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id UUID NOT NULL REFERENCES auctions(id) ON DELETE CASCADE,
  bidder_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  max_amount NUMERIC(12, 2) NOT NULL CHECK (max_amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bids_auction_id_idx ON bids (auction_id, max_amount DESC, created_at);
CREATE INDEX IF NOT EXISTS bids_bidder_id_idx ON bids (bidder_id, created_at DESC);

ALTER TABLE bids ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Bidders can view their own bids" ON bids;
CREATE POLICY "Bidders can view their own bids"
  ON bids FOR SELECT
  TO authenticated
  USING (bidder_id = (select auth.uid()));

-- Bid increment by price band ------------------------------------------------
CREATE OR REPLACE FUNCTION bid_increment(price NUMERIC)
RETURNS NUMERIC
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN price < 100 THEN 5
    WHEN price < 500 THEN 10
    WHEN price < 1000 THEN 25
    WHEN price < 5000 THEN 50
    ELSE 100
  END::NUMERIC;
$$;

-- Place a bid (atomic, proxy bidding) ----------------------------------------
-- The caller sets the most they are willing to pay. The visible price only
-- rises as far as needed to beat the next highest maximum. Ties go to the
-- earlier bidder.
CREATE OR REPLACE FUNCTION place_bid(p_auction_id UUID, p_max NUMERIC)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_auction auctions%ROWTYPE;
  v_private auction_private%ROWTYPE;
  v_seller UUID;
  v_listing_status TEXT;
  v_min NUMERIC;
  v_price NUMERIC;
  v_previous_leader UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_auction FROM auctions WHERE id = p_auction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'auction_not_found';
  END IF;
  IF v_auction.status <> 'live' OR now() >= v_auction.ends_at THEN
    RAISE EXCEPTION 'auction_closed';
  END IF;

  SELECT user_id, status INTO v_seller, v_listing_status
  FROM listings WHERE id = v_auction.listing_id;
  IF v_listing_status <> 'active' THEN
    RAISE EXCEPTION 'auction_closed';
  END IF;
  IF v_seller = v_uid THEN
    RAISE EXCEPTION 'own_auction';
  END IF;
  IF EXISTS (
    SELECT 1 FROM orders
    WHERE listing_id = v_auction.listing_id
      AND status NOT IN ('payment_failed', 'cancelled', 'refunded')
  ) THEN
    RAISE EXCEPTION 'auction_closed';
  END IF;

  SELECT * INTO v_private FROM auction_private WHERE auction_id = p_auction_id FOR UPDATE;
  v_previous_leader := v_private.leader_id;
  p_max := round(p_max, 2);

  IF v_private.leader_id = v_uid THEN
    IF p_max <= v_private.leader_max THEN
      RAISE EXCEPTION 'must_exceed_your_max';
    END IF;
    INSERT INTO bids (auction_id, bidder_id, max_amount) VALUES (p_auction_id, v_uid, p_max);
    v_private.leader_max := p_max;
    v_price := v_auction.current_price;
  ELSE
    v_min := CASE
      WHEN v_auction.bid_count = 0 THEN v_auction.starting_price
      ELSE v_auction.current_price + bid_increment(v_auction.current_price)
    END;
    IF p_max < v_min THEN
      RAISE EXCEPTION 'bid_too_low:%', v_min;
    END IF;

    INSERT INTO bids (auction_id, bidder_id, max_amount) VALUES (p_auction_id, v_uid, p_max);

    IF v_private.leader_id IS NULL THEN
      v_private.leader_id := v_uid;
      v_private.leader_max := p_max;
      v_price := v_auction.starting_price;
    ELSIF p_max > v_private.leader_max THEN
      v_price := least(p_max, v_private.leader_max + bid_increment(v_private.leader_max));
      v_private.leader_id := v_uid;
      v_private.leader_max := p_max;
    ELSE
      v_price := least(v_private.leader_max, p_max + bid_increment(p_max));
    END IF;
  END IF;

  IF v_private.reserve_price IS NOT NULL
     AND v_private.leader_max >= v_private.reserve_price
     AND v_price < v_private.reserve_price THEN
    v_price := v_private.reserve_price;
  END IF;

  UPDATE auction_private
  SET leader_id = v_private.leader_id, leader_max = v_private.leader_max
  WHERE auction_id = p_auction_id;

  UPDATE auctions
  SET current_price = v_price,
      bid_count = bid_count + CASE WHEN v_previous_leader = v_uid THEN 0 ELSE 1 END,
      reserve_met = (v_private.reserve_price IS NULL OR v_private.leader_max >= v_private.reserve_price)
  WHERE id = p_auction_id;

  RETURN jsonb_build_object(
    'leading', v_private.leader_id = v_uid,
    'current_price', v_price,
    'outbid_user', CASE
      WHEN v_previous_leader IS NOT NULL AND v_previous_leader <> v_private.leader_id
      THEN v_previous_leader END
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION place_bid(UUID, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION place_bid(UUID, NUMERIC) TO authenticated;

-- What the caller sees about their own position in an auction --------------
CREATE OR REPLACE FUNCTION my_auction_position(p_auction_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'has_bid', EXISTS (
      SELECT 1 FROM bids WHERE auction_id = p_auction_id AND bidder_id = auth.uid()
    ),
    'leading', COALESCE((SELECT leader_id = auth.uid() FROM auction_private WHERE auction_id = p_auction_id), false),
    'my_max', (
      SELECT max(max_amount) FROM bids WHERE auction_id = p_auction_id AND bidder_id = auth.uid()
    ),
    'won', COALESCE((SELECT winner_id = auth.uid() FROM auction_private WHERE auction_id = p_auction_id), false)
  );
$$;

REVOKE EXECUTE ON FUNCTION my_auction_position(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION my_auction_position(UUID) TO authenticated;

-- Offers -------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  proposed_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'accepted', 'declined', 'countered', 'withdrawn', 'expired'
  )),
  parent_offer_id UUID REFERENCES offers(id) ON DELETE SET NULL,
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (proposed_by IN (buyer_id, seller_id))
);

CREATE UNIQUE INDEX IF NOT EXISTS offers_one_pending_per_conversation
  ON offers (conversation_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS offers_conversation_id_idx ON offers (conversation_id, created_at);

ALTER TABLE offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants can view offers" ON offers;
CREATE POLICY "Participants can view offers"
  ON offers FOR SELECT
  TO authenticated
  USING (buyer_id = (select auth.uid()) OR seller_id = (select auth.uid()));

-- Strikes ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_strikes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('unpaid_auction', 'unpaid_offer', 'seller_cancelled')),
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_strikes_user_id_idx ON user_strikes (user_id);

ALTER TABLE user_strikes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own strikes" ON user_strikes;
CREATE POLICY "Users can view their own strikes"
  ON user_strikes FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()) OR (select is_admin()));

-- Realtime -----------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['messages', 'offers', 'auctions'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END;
$$;
