CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT,
  parent_id UUID REFERENCES categories(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Everyone can view categories (read-only for public)
CREATE POLICY "Categories are viewable by everyone"
  ON categories FOR SELECT
  USING (true);

ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
