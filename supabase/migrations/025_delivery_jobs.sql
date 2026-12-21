-- Job board for our own drivers: operations publishes a paid courier order
-- as a job, an approved driver takes it and moves the order through pickup
-- and delivery. Drivers only read their own jobs; the open board, addresses
-- and every write go through the server (service role).
-- Idempotent: safe to run more than once.

CREATE TABLE IF NOT EXISTS delivery_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  driver_id UUID REFERENCES drivers(user_id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN (
    'open', 'accepted', 'picked_up', 'out_for_delivery', 'delivered', 'failed', 'cancelled'
  )),
  delivery_fee NUMERIC(12, 2) NOT NULL CHECK (delivery_fee >= 0),
  driver_rate NUMERIC(5, 4) NOT NULL CHECK (driver_rate BETWEEN 0 AND 1),
  driver_pay NUMERIC(12, 2) NOT NULL CHECK (driver_pay >= 0),
  ops_note TEXT CHECK (char_length(ops_note) <= 500),
  pickup_photo_path TEXT CHECK (char_length(pickup_photo_path) <= 300),
  failure_reason TEXT CHECK (failure_reason IN (
    'seller_unavailable', 'item_not_ready', 'item_mismatch', 'buyer_unavailable',
    'wrong_address', 'refused', 'vehicle_issue', 'other'
  )),
  failure_note TEXT CHECK (char_length(failure_note) <= 1000),
  published_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  picked_up_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS delivery_jobs_one_active_idx
  ON delivery_jobs (order_id)
  WHERE status IN ('open', 'accepted', 'picked_up', 'out_for_delivery');
CREATE INDEX IF NOT EXISTS delivery_jobs_open_idx
  ON delivery_jobs (published_at) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS delivery_jobs_driver_idx
  ON delivery_jobs (driver_id, published_at DESC);
CREATE INDEX IF NOT EXISTS delivery_jobs_order_idx
  ON delivery_jobs (order_id, published_at DESC);

ALTER TABLE delivery_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON delivery_jobs FROM anon, authenticated;
GRANT SELECT ON delivery_jobs TO authenticated;

DROP POLICY IF EXISTS "Drivers can view their own jobs" ON delivery_jobs;
CREATE POLICY "Drivers can view their own jobs"
  ON delivery_jobs FOR SELECT TO authenticated
  USING (driver_id = (select auth.uid()));

CREATE OR REPLACE TRIGGER delivery_jobs_updated_at
  BEFORE UPDATE ON delivery_jobs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- A job can only be taken by an approved driver who isn't part of the order --
CREATE OR REPLACE FUNCTION guard_delivery_job_driver()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.driver_id IS NULL OR NEW.driver_id IS NOT DISTINCT FROM OLD.driver_id THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM drivers WHERE user_id = NEW.driver_id AND status = 'approved') THEN
    RAISE EXCEPTION 'driver_not_approved';
  END IF;
  IF EXISTS (
    SELECT 1 FROM orders
    WHERE id = NEW.order_id AND NEW.driver_id IN (buyer_id, seller_id)
  ) THEN
    RAISE EXCEPTION 'driver_is_order_party';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_delivery_job_driver ON delivery_jobs;
CREATE TRIGGER guard_delivery_job_driver
  BEFORE UPDATE OF driver_id ON delivery_jobs
  FOR EACH ROW EXECUTE FUNCTION guard_delivery_job_driver();

-- Drivers appear in the order history --------------------------------------
ALTER TABLE order_events DROP CONSTRAINT IF EXISTS order_events_actor_role_check;
ALTER TABLE order_events
  ADD CONSTRAINT order_events_actor_role_check
  CHECK (actor_role IN ('buyer', 'seller', 'admin', 'system', 'driver'));

-- Pickup and delivery photos -----------------------------------------------
DROP POLICY IF EXISTS "Drivers can upload photos of their active jobs" ON storage.objects;
CREATE POLICY "Drivers can upload photos of their active jobs"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'delivery-proofs'
    AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
    AND EXISTS (
      SELECT 1 FROM public.delivery_jobs j
      WHERE j.order_id::text = (storage.foldername(name))[1]
        AND j.driver_id = (select auth.uid())
        AND j.status IN ('accepted', 'out_for_delivery')
    )
  );
