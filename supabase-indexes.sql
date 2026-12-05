-- Supabase Database Indexes for Performance Optimization
-- Run these in Supabase SQL Editor

-- 1. Menu Items: Composite index for filtering by category + availability
CREATE INDEX IF NOT EXISTS idx_menu_items_category_available 
ON menu_items(category, is_available);

-- 2. Menu Items: Index for dietary filtering
CREATE INDEX IF NOT EXISTS idx_menu_items_dietary 
ON menu_items(dietary);

-- 3. Menu Items: Index for price-based queries (Under ₹99)
CREATE INDEX IF NOT EXISTS idx_menu_items_price 
ON menu_items(price);

-- 4. Menu Items: Index for tag-based queries (Newly Launched, Bestseller, etc.)
CREATE INDEX IF NOT EXISTS idx_menu_items_tag 
ON menu_items(tag);

-- 5. Menu Items: Full-text search index for name/description
CREATE INDEX IF NOT EXISTS idx_menu_items_search 
ON menu_items USING gin(to_tsvector('english', name || ' ' || description));

-- 6. Orders: Composite index for customer phone + status (user order history)
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone_status 
ON orders(customer_phone, status);

-- 7. Orders: Index for status filtering (live orders board)
CREATE INDEX IF NOT EXISTS idx_orders_status 
ON orders(status);

-- 8. Orders: Index for rider assignment queries
CREATE INDEX IF NOT EXISTS idx_orders_rider_id 
ON orders(rider_id);

-- 9. Orders: Index for created timestamp (sorting)
CREATE INDEX IF NOT EXISTS idx_orders_created_timestamp 
ON orders(created_timestamp DESC);

-- 10. Riders: Index for phone lookup (driver login)
CREATE INDEX IF NOT EXISTS idx_riders_phone 
ON riders(phone);

-- 11. Coupons: Index for code lookup
CREATE INDEX IF NOT EXISTS idx_coupons_code 
ON coupons(code);

-- 12. Coupons: Index for active coupons
CREATE INDEX IF NOT EXISTS idx_coupons_active 
ON coupons(is_active);

-- 13. Menu Items: Composite for category + available + price (common query pattern)
CREATE INDEX IF NOT EXISTS idx_menu_items_cat_avail_price 
ON menu_items(category, is_available, price);

-- 14. Orders: Composite for customer phone + status + created (user history)
CREATE INDEX IF NOT EXISTS idx_orders_phone_status_created 
ON orders(customer_phone, status, created_timestamp DESC);

-- Verify indexes
SELECT 
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename IN ('menu_items', 'orders', 'riders', 'coupons')
ORDER BY tablename, indexname;