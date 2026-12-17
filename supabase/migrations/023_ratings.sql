-- Ratings: buyer and seller rate each other after a completed order.
-- Idempotent: safe to run more than once.

CREATE TABLE IF NOT EXISTS order_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  rater_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  ratee_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  rater_role TEXT NOT NULL CHECK (rater_role IN ('buyer', 'seller')),
  stars SMALLINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT order_ratings_order_rater_key UNIQUE (order_id, rater_id),
  CONSTRAINT order_ratings_not_self CHECK (rater_id <> ratee_id)
);

CREATE INDEX IF NOT EXISTS order_ratings_ratee_idx ON order_ratings (ratee_id, created_at DESC);

ALTER TABLE order_ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Ratings are public" ON order_ratings;
CREATE POLICY "Ratings are public"
  ON order_ratings FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE ON order_ratings FROM anon, authenticated;
GRANT SELECT ON order_ratings TO anon, authenticated;

-- The rating must match a completed order and its two parties -------------
CREATE OR REPLACE FUNCTION guard_order_rating()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  o orders%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Ratings cannot be changed';
  END IF;

  SELECT * INTO o FROM orders WHERE id = NEW.order_id;
  IF NOT FOUND OR o.status <> 'completed' THEN
    RAISE EXCEPTION 'Only completed orders can be rated';
  END IF;

  IF NOT (
    (NEW.rater_role = 'buyer' AND NEW.rater_id = o.buyer_id AND NEW.ratee_id = o.seller_id)
    OR (NEW.rater_role = 'seller' AND NEW.rater_id = o.seller_id AND NEW.ratee_id = o.buyer_id)
  ) THEN
    RAISE EXCEPTION 'The rating does not match the order';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_order_rating ON order_ratings;
CREATE TRIGGER guard_order_rating
  BEFORE INSERT OR UPDATE ON order_ratings
  FOR EACH ROW EXECUTE FUNCTION guard_order_rating();

-- Public summary per user -------------------------------------------------
CREATE OR REPLACE FUNCTION user_rating_summary(p_user_id UUID)
RETURNS TABLE (average_stars NUMERIC, rating_count INTEGER)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT round(avg(r.stars)::numeric, 1), count(*)::integer
  FROM order_ratings r
  WHERE r.ratee_id = p_user_id;
$$;

REVOKE ALL ON FUNCTION user_rating_summary(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION user_rating_summary(UUID) TO anon, authenticated;
