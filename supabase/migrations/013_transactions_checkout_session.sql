-- Checkout Sessions in payment mode create their PaymentIntent only when the
-- buyer pays, so the transaction is linked to Stripe by the session id and the
-- payment intent id is filled in by the webhook.
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS stripe_checkout_session_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_stripe_checkout_session_id
  ON transactions(stripe_checkout_session_id);
