-- Seed categories and subcategories
INSERT INTO categories (name, slug, icon, parent_id) VALUES
  ('Electronics', 'electronics', 'smartphone', NULL),
  ('Vehicles', 'vehicles', 'car', NULL),
  ('Property', 'property', 'building', NULL),
  ('Fashion', 'fashion', 'shirt', NULL),
  ('Home & Garden', 'home-garden', 'home', NULL),
  ('Jobs', 'jobs', 'briefcase', NULL),
  ('Services', 'services', 'wrench', NULL),
  ('Community', 'community', 'users', NULL)
ON CONFLICT (slug) DO NOTHING;

-- Subcategories for Electronics
INSERT INTO categories (name, slug, icon, parent_id) 
SELECT 'Phones & Tablets', 'phones-tablets', 'smartphone', id FROM categories WHERE slug = 'electronics'
UNION ALL
SELECT 'Computers & Laptops', 'computers-laptops', 'monitor', id FROM categories WHERE slug = 'electronics'
UNION ALL
SELECT 'TV & Audio', 'tv-audio', 'tv', id FROM categories WHERE slug = 'electronics'
UNION ALL
SELECT 'Gaming', 'gaming', 'gamepad', id FROM categories WHERE slug = 'electronics'
ON CONFLICT (slug) DO NOTHING;

-- Subcategories for Vehicles
INSERT INTO categories (name, slug, icon, parent_id) 
SELECT 'Cars', 'cars', 'car', id FROM categories WHERE slug = 'vehicles'
UNION ALL
SELECT 'Bikes', 'bikes', 'bike', id FROM categories WHERE slug = 'vehicles'
UNION ALL
SELECT 'Boats', 'boats', 'ship', id FROM categories WHERE slug = 'vehicles'
ON CONFLICT (slug) DO NOTHING;

-- Subcategories for Property
INSERT INTO categories (name, slug, icon, parent_id) 
SELECT 'Apartment', 'apartment', 'building', id FROM categories WHERE slug = 'property'
UNION ALL
SELECT 'Villa', 'villa', 'home', id FROM categories WHERE slug = 'property'
UNION ALL
SELECT 'Commercial', 'commercial', 'store', id FROM categories WHERE slug = 'property'
ON CONFLICT (slug) DO NOTHING;

-- Subcategories for Fashion
INSERT INTO categories (name, slug, icon, parent_id) 
SELECT 'Clothing', 'clothing', 'shirt', id FROM categories WHERE slug = 'fashion'
UNION ALL
SELECT 'Shoes', 'shoes', 'shoe', id FROM categories WHERE slug = 'fashion'
UNION ALL
SELECT 'Accessories', 'accessories', 'watch', id FROM categories WHERE slug = 'fashion'
ON CONFLICT (slug) DO NOTHING;

-- Subcategories for Home & Garden
INSERT INTO categories (name, slug, icon, parent_id) 
SELECT 'Furniture', 'furniture', 'sofa', id FROM categories WHERE slug = 'home-garden'
UNION ALL
SELECT 'Decor', 'decor', 'palette', id FROM categories WHERE slug = 'home-garden'
UNION ALL
SELECT 'Appliances', 'appliances', 'refrigerator', id FROM categories WHERE slug = 'home-garden'
ON CONFLICT (slug) DO NOTHING;

-- Subcategories for Jobs
INSERT INTO categories (name, slug, icon, parent_id) 
SELECT 'IT & Tech', 'it-tech', 'monitor', id FROM categories WHERE slug = 'jobs'
UNION ALL
SELECT 'Sales & Marketing', 'sales-marketing', 'trending-up', id FROM categories WHERE slug = 'jobs'
UNION ALL
SELECT 'Hospitality', 'hospitality', 'coffee', id FROM categories WHERE slug = 'jobs'
UNION ALL
SELECT 'Education', 'education', 'book', id FROM categories WHERE slug = 'jobs'
ON CONFLICT (slug) DO NOTHING;

-- Subcategories for Services
INSERT INTO categories (name, slug, icon, parent_id) 
SELECT 'Repair & Maintenance', 'repair-maintenance', 'wrench', id FROM categories WHERE slug = 'services'
UNION ALL
SELECT 'Cleaning', 'cleaning', 'spray-can', id FROM categories WHERE slug = 'services'
UNION ALL
SELECT 'Moving & Transport', 'moving-transport', 'truck', id FROM categories WHERE slug = 'services'
UNION ALL
SELECT 'Tutoring', 'tutoring', 'graduation-cap', id FROM categories WHERE slug = 'services'
ON CONFLICT (slug) DO NOTHING;

-- Subcategories for Community
INSERT INTO categories (name, slug, icon, parent_id) 
SELECT 'Events & Activities', 'events-activities', 'calendar', id FROM categories WHERE slug = 'community'
UNION ALL
SELECT 'Pets', 'pets', 'paw-print', id FROM categories WHERE slug = 'community'
UNION ALL
SELECT 'Lost & Found', 'lost-found', 'search', id FROM categories WHERE slug = 'community'
UNION ALL
SELECT 'Volunteering', 'volunteering', 'heart', id FROM categories WHERE slug = 'community'
ON CONFLICT (slug) DO NOTHING;
