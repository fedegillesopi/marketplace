-- Transactions are written only by the server with the service role
-- (createCheckoutSession and the Stripe webhook), which bypasses RLS.
-- The open policies from 010 let any authenticated user insert or update
-- any transaction, so they are removed.
DROP POLICY IF EXISTS "System can insert transactions" ON transactions;
DROP POLICY IF EXISTS "System can update transactions" ON transactions;
