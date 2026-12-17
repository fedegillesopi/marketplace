-- Receipt confirmation and problem reports. The buyer can confirm receipt of
-- a delivered order, which brings the payout forward to the next cron run, or
-- report a problem with photos before the payout hold ends, which moves the
-- order to disputed and freezes the payout until operations resolves it.
-- Reports are written only by the server (service role); photos live in a
-- private bucket and are shown through signed URLs.

-- Orders: when the buyer confirmed receipt --------------------------------
ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_confirmed_at TIMESTAMPTZ;

-- Problem reports ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_problem_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL CHECK (reason IN (
    'not_as_described', 'damaged', 'missing_parts', 'not_received', 'other'
  )),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 2000),
  photo_paths TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(photo_paths) <= 5),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  seller_response TEXT CHECK (char_length(seller_response) BETWEEN 1 AND 2000),
  seller_responded_at TIMESTAMPTZ,
  resolution TEXT CHECK (resolution IS NULL OR resolution IN ('released', 'refunded')),
  resolution_note TEXT CHECK (char_length(resolution_note) <= 1000),
  resolved_at TIMESTAMPTZ,
  resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (status = 'open' OR (resolution IS NOT NULL AND resolved_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS order_problem_reports_open_idx
  ON order_problem_reports (created_at) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS order_problem_reports_buyer_idx ON order_problem_reports (buyer_id);
CREATE INDEX IF NOT EXISTS order_problem_reports_seller_idx ON order_problem_reports (seller_id);

ALTER TABLE order_problem_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Order participants and admins can view problem reports" ON order_problem_reports;
CREATE POLICY "Order participants and admins can view problem reports"
  ON order_problem_reports FOR SELECT
  TO authenticated
  USING (
    buyer_id = (select auth.uid())
    OR seller_id = (select auth.uid())
    OR (select is_admin())
  );

CREATE OR REPLACE TRIGGER order_problem_reports_updated_at
  BEFORE UPDATE ON order_problem_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- Problem photos (private bucket) ------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('problem-photos', 'problem-photos', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Buyers can upload problem photos for delivered orders" ON storage.objects;
CREATE POLICY "Buyers can upload problem photos for delivered orders"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'problem-photos'
    AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id::text = (storage.foldername(name))[1]
        AND o.buyer_id = (select auth.uid())
        AND o.status = 'delivered'
        AND o.released_at IS NULL
        AND o.release_after > now()
    )
  );

DROP POLICY IF EXISTS "Order participants and admins can view problem photos" ON storage.objects;
CREATE POLICY "Order participants and admins can view problem photos"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'problem-photos'
    AND (
      (select public.is_admin())
      OR EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id::text = (storage.foldername(name))[1]
          AND (o.buyer_id = (select auth.uid()) OR o.seller_id = (select auth.uid()))
      )
    )
  );
