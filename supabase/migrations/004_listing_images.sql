CREATE TABLE IF NOT EXISTS listing_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS listing_images_listing_id_idx ON listing_images(listing_id);
CREATE INDEX IF NOT EXISTS listing_images_order_idx ON listing_images("order");

-- RLS: anyone can view images of active listings (handled via listing visibility)
CREATE POLICY "Anyone can view listing images"
  ON listing_images FOR SELECT
  USING (true);

-- RLS: authenticated users can create images for their listings
CREATE POLICY "Authenticated users can create listing images"
  ON listing_images FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM listings
      WHERE listings.id = listing_id
      AND listings.user_id = auth.uid()
    )
  );

-- RLS: users can update images of their listings
CREATE POLICY "Users can update their listing images"
  ON listing_images FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM listings
      WHERE listings.id = listing_id
      AND listings.user_id = auth.uid()
    )
  );

-- RLS: users can delete images of their listings
CREATE POLICY "Users can delete their listing images"
  ON listing_images FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM listings
      WHERE listings.id = listing_id
      AND listings.user_id = auth.uid()
    )
  );

ALTER TABLE listing_images ENABLE ROW LEVEL SECURITY;
