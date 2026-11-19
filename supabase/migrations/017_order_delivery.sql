-- Phase 2 base: delivery step without a map. The buyer chooses courier
-- delivery to a Dubai area or in-person pickup before paying. The delivery
-- address and the handover code live in order_deliveries, which only the
-- buyer and admins can read and only the server writes. Couriers are
-- coordinated by hand from the operations panel.

-- Listings: sellers opt in to in-person pickup ---------------------------
ALTER TABLE listings ADD COLUMN IF NOT EXISTS allows_local_pickup BOOLEAN NOT NULL DEFAULT false;

-- Orders: what both parties can see about the delivery -------------------
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_method TEXT;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_delivery_method_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_delivery_method_check
  CHECK (delivery_method IS NULL OR delivery_method IN ('courier', 'local_pickup'));

ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_area TEXT
  CHECK (char_length(delivery_area) <= 60);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_pickup_at TIMESTAMPTZ;

-- Delivery details (private) ---------------------------------------------
CREATE TABLE IF NOT EXISTS order_deliveries (
  order_id UUID PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('courier', 'local_pickup')),
  area TEXT CHECK (char_length(area) <= 60),
  address TEXT CHECK (char_length(address) BETWEEN 5 AND 300),
  instructions TEXT CHECK (char_length(instructions) <= 300),
  recipient_name TEXT CHECK (char_length(recipient_name) <= 100),
  recipient_phone TEXT CHECK (char_length(recipient_phone) <= 30),
  leave_at_door BOOLEAN NOT NULL DEFAULT false,
  quote_status TEXT NOT NULL DEFAULT 'auto'
    CHECK (quote_status IN ('auto', 'pending', 'quoted')),
  handover_code TEXT NOT NULL CHECK (handover_code ~ '^[0-9]{6}$'),
  code_attempts INTEGER NOT NULL DEFAULT 0,
  courier_reference TEXT CHECK (char_length(courier_reference) <= 200),
  proof_photo_path TEXT CHECK (char_length(proof_photo_path) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    method = 'local_pickup'
    OR (area IS NOT NULL AND address IS NOT NULL
        AND recipient_name IS NOT NULL AND recipient_phone IS NOT NULL)
  ),
  CHECK (NOT leave_at_door OR method = 'courier')
);

CREATE INDEX IF NOT EXISTS order_deliveries_quote_idx
  ON order_deliveries (quote_status) WHERE quote_status = 'pending';

ALTER TABLE order_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Buyers and admins can view delivery details" ON order_deliveries;
CREATE POLICY "Buyers and admins can view delivery details"
  ON order_deliveries FOR SELECT
  TO authenticated
  USING (buyer_id = (select auth.uid()) OR (select is_admin()));

CREATE OR REPLACE TRIGGER order_deliveries_updated_at
  BEFORE UPDATE ON order_deliveries
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- Proof of delivery photos (private bucket, uploaded by admins) ----------
INSERT INTO storage.buckets (id, name, public)
VALUES ('delivery-proofs', 'delivery-proofs', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Admins can upload delivery proofs" ON storage.objects;
CREATE POLICY "Admins can upload delivery proofs"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'delivery-proofs' AND (select public.is_admin()));

DROP POLICY IF EXISTS "Admins can view delivery proofs" ON storage.objects;
CREATE POLICY "Admins can view delivery proofs"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'delivery-proofs' AND (select public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete delivery proofs" ON storage.objects;
CREATE POLICY "Admins can delete delivery proofs"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'delivery-proofs' AND (select public.is_admin()));
