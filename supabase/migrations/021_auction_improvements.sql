-- Auction improvements: bid validation, anti-sniping, private outbid events,
-- buying restrictions for users with strikes and second-chance orders.

-- Second-chance orders (runner-up after the winner did not pay) -------------
ALTER TABLE orders ADD COLUMN IF NOT EXISTS second_chance BOOLEAN NOT NULL DEFAULT false;

-- Outbid events: written by place_bid, read and emailed by the server --------
CREATE TABLE IF NOT EXISTS auction_outbid_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id UUID NOT NULL REFERENCES auctions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notified_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS auction_outbid_events_pending_idx
  ON auction_outbid_events (auction_id, created_at) WHERE notified_at IS NULL;

ALTER TABLE auction_outbid_events ENABLE ROW LEVEL SECURITY;

-- Strikes: 3 or more in the last 180 days block bidding, Buy now and offers --
CREATE INDEX IF NOT EXISTS user_strikes_user_created_idx ON user_strikes (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION user_is_restricted(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*) >= 3
  FROM user_strikes
  WHERE user_id = p_user_id
    AND created_at > now() - interval '180 days';
$$;

REVOKE EXECUTE ON FUNCTION user_is_restricted(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION user_is_restricted(UUID) TO service_role;

-- Place a bid ----------------------------------------------------------------
-- Same proxy bidding as 015, plus: amount validation, start time, strike
-- restriction, anti-sniping (a bid from someone other than the leader in the
-- last 2 minutes pushes the end to now + 2 minutes) and a private outbid
-- event instead of returning the previous leader to the caller.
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
  v_ends_at TIMESTAMPTZ;
  v_extend CONSTANT INTERVAL := interval '2 minutes';
  v_max_amount CONSTANT NUMERIC := 10000000;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_max IS NULL OR p_max = 'NaN'::NUMERIC OR p_max <= 0 OR p_max > v_max_amount THEN
    RAISE EXCEPTION 'invalid_amount';
  END IF;

  IF user_is_restricted(v_uid) THEN
    RAISE EXCEPTION 'account_restricted';
  END IF;

  SELECT * INTO v_auction FROM auctions WHERE id = p_auction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'auction_not_found';
  END IF;
  IF v_auction.status <> 'live' OR now() >= v_auction.ends_at THEN
    RAISE EXCEPTION 'auction_closed';
  END IF;
  IF now() < v_auction.starts_at THEN
    RAISE EXCEPTION 'auction_not_started';
  END IF;

  SELECT user_id, status INTO v_seller, v_listing_status
  FROM listings WHERE id = v_auction.listing_id;
  IF v_listing_status IS DISTINCT FROM 'active' THEN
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
  IF NOT FOUND THEN
    RAISE EXCEPTION 'auction_not_found';
  END IF;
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

  v_ends_at := v_auction.ends_at;
  IF v_previous_leader IS DISTINCT FROM v_uid AND v_auction.ends_at - now() < v_extend THEN
    v_ends_at := now() + v_extend;
  END IF;

  UPDATE auction_private
  SET leader_id = v_private.leader_id, leader_max = v_private.leader_max
  WHERE auction_id = p_auction_id;

  UPDATE auctions
  SET current_price = v_price,
      ends_at = v_ends_at,
      bid_count = bid_count + CASE WHEN v_previous_leader = v_uid THEN 0 ELSE 1 END,
      reserve_met = (v_private.reserve_price IS NULL OR v_private.leader_max >= v_private.reserve_price)
  WHERE id = p_auction_id;

  IF v_previous_leader IS NOT NULL AND v_previous_leader <> v_private.leader_id THEN
    INSERT INTO auction_outbid_events (auction_id, user_id)
    VALUES (p_auction_id, v_previous_leader);
  END IF;

  RETURN jsonb_build_object(
    'leading', v_private.leader_id = v_uid,
    'current_price', v_price,
    'ends_at', v_ends_at,
    'extended', v_ends_at <> v_auction.ends_at
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION place_bid(UUID, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION place_bid(UUID, NUMERIC) TO authenticated;
