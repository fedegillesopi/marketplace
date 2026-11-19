-- Phase 1 base: held payments through orders, four-level condition,
-- delivery attributes, private pickup address and an admin list for the
-- operations panel. Orders and order events are written only by the server
-- with the service role; users read their own.

-- Listings: condition scale ----------------------------------------------
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_condition_check;
UPDATE listings SET condition = 'good' WHERE condition = 'used';
ALTER TABLE listings
  ADD CONSTRAINT listings_condition_check
  CHECK (condition IN ('new', 'like_new', 'good', 'fair'));

-- Listings: attributes used by the delivery quote -------------------------
ALTER TABLE listings ADD COLUMN IF NOT EXISTS item_size TEXT NOT NULL DEFAULT 'small';
ALTER TABLE listings ADD COLUMN IF NOT EXISTS weight_band TEXT NOT NULL DEFAULT 'under_5kg';
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_item_size_check;
ALTER TABLE listings
  ADD CONSTRAINT listings_item_size_check
  CHECK (item_size IN ('small', 'medium', 'large'));
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_weight_band_check;
ALTER TABLE listings
  ADD CONSTRAINT listings_weight_band_check
  CHECK (weight_band IN ('under_5kg', '5_to_20kg', '20_to_50kg', 'over_50kg'));

-- Listings: contact details are no longer shared --------------------------
ALTER TABLE listings DROP COLUMN IF EXISTS contact_email;
ALTER TABLE listings DROP COLUMN IF EXISTS contact_phone;

-- Admins -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can see their own row" ON admins;
CREATE POLICY "Admins can see their own row"
  ON admins FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM admins WHERE user_id = auth.uid());
$$;

REVOKE EXECUTE ON FUNCTION is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION is_admin() TO authenticated;

-- Private pickup address -------------------------------------------------
CREATE TABLE IF NOT EXISTS listing_pickups (
  listing_id UUID PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  address TEXT NOT NULL CHECK (char_length(address) BETWEEN 5 AND 300),
  pickup_window TEXT CHECK (char_length(pickup_window) <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE listing_pickups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sellers can view their pickup address" ON listing_pickups;
CREATE POLICY "Sellers can view their pickup address"
  ON listing_pickups FOR SELECT
  TO authenticated
  USING (seller_id = (select auth.uid()));

DROP POLICY IF EXISTS "Sellers can add a pickup address to their listing" ON listing_pickups;
CREATE POLICY "Sellers can add a pickup address to their listing"
  ON listing_pickups FOR INSERT
  TO authenticated
  WITH CHECK (
    seller_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM listings l
      WHERE l.id = listing_id AND l.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Sellers can update their pickup address" ON listing_pickups;
CREATE POLICY "Sellers can update their pickup address"
  ON listing_pickups FOR UPDATE
  TO authenticated
  USING (seller_id = (select auth.uid()))
  WITH CHECK (
    seller_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM listings l
      WHERE l.id = listing_id AND l.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Sellers can delete their pickup address" ON listing_pickups;
CREATE POLICY "Sellers can delete their pickup address"
  ON listing_pickups FOR DELETE
  TO authenticated
  USING (seller_id = (select auth.uid()));

CREATE OR REPLACE TRIGGER listing_pickups_updated_at
  BEFORE UPDATE ON listing_pickups
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- Orders -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  item_price NUMERIC(12, 2) NOT NULL CHECK (item_price >= 0),
  delivery_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  fee_rate NUMERIC(5, 4) NOT NULL,
  platform_fee NUMERIC(12, 2) NOT NULL CHECK (platform_fee >= 0),
  seller_amount NUMERIC(12, 2) NOT NULL CHECK (seller_amount >= 0),
  total NUMERIC(12, 2) NOT NULL CHECK (total >= 0),
  currency TEXT NOT NULL DEFAULT 'AED' CHECK (currency IN ('AED')),
  status TEXT NOT NULL DEFAULT 'awaiting_payment' CHECK (status IN (
    'awaiting_payment', 'paid', 'awaiting_pickup', 'picked_up',
    'out_for_delivery', 'delivered', 'completed',
    'payment_failed', 'cancelled', 'delivery_failed', 'disputed', 'refunded'
  )),
  stripe_checkout_session_id TEXT UNIQUE,
  stripe_payment_intent_id TEXT,
  stripe_charge_id TEXT,
  stripe_transfer_id TEXT,
  stripe_refund_id TEXT,
  paid_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  release_after TIMESTAMPTZ,
  released_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (buyer_id <> seller_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS orders_one_open_per_listing
  ON orders (listing_id)
  WHERE status NOT IN ('payment_failed', 'cancelled', 'refunded');

CREATE INDEX IF NOT EXISTS orders_buyer_id_idx ON orders (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_seller_id_idx ON orders (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);
CREATE INDEX IF NOT EXISTS orders_payment_intent_idx ON orders (stripe_payment_intent_id);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Buyers, sellers and admins can view orders" ON orders;
CREATE POLICY "Buyers, sellers and admins can view orders"
  ON orders FOR SELECT
  TO authenticated
  USING (
    buyer_id = (select auth.uid())
    OR seller_id = (select auth.uid())
    OR (select is_admin())
  );

CREATE OR REPLACE TRIGGER orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- Order events (status history) -------------------------------------------
CREATE TABLE IF NOT EXISTS order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('buyer', 'seller', 'admin', 'system')),
  note TEXT CHECK (char_length(note) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_events_order_id_idx ON order_events (order_id, created_at);

ALTER TABLE order_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Order participants and admins can view events" ON order_events;
CREATE POLICY "Order participants and admins can view events"
  ON order_events FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_id
        AND (o.buyer_id = (select auth.uid()) OR o.seller_id = (select auth.uid()))
    )
    OR (select is_admin())
  );

-- Buyers keep access to listings they ordered after they are marked sold --
DROP POLICY IF EXISTS "Buyers can view listings they ordered" ON listings;
CREATE POLICY "Buyers can view listings they ordered"
  ON listings FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.listing_id = listings.id AND o.buyer_id = (select auth.uid())
    )
  );
