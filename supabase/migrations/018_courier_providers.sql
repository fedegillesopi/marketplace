-- Courier providers: an order delivered by courier is handled by hand
-- (manual), booked with Quiqup, or assigned to one of our own drivers
-- (driver, later). The provider's ids and raw state live in the private
-- order_deliveries row; the public tracking link lives on orders so both
-- buyer and seller can see it.

ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_provider TEXT;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_courier_provider_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_courier_provider_check
  CHECK (courier_provider IS NULL OR courier_provider IN ('manual', 'quiqup', 'driver'));

ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_tracking_url TEXT
  CHECK (char_length(courier_tracking_url) <= 500);

ALTER TABLE order_deliveries ADD COLUMN IF NOT EXISTS courier_order_id TEXT;
ALTER TABLE order_deliveries ADD COLUMN IF NOT EXISTS courier_state TEXT
  CHECK (char_length(courier_state) <= 60);
ALTER TABLE order_deliveries ADD COLUMN IF NOT EXISTS courier_state_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS order_deliveries_courier_order_idx
  ON order_deliveries (courier_order_id)
  WHERE courier_order_id IS NOT NULL;
