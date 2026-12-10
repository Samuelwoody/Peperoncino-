CREATE TABLE IF NOT EXISTS visitor_requests (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  kind TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, details TEXT NOT NULL,
  source TEXT NOT NULL, campaign TEXT NOT NULL, promotions INTEGER NOT NULL DEFAULT 0,
  consent_version TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pendiente',
  next_step TEXT NOT NULL, follow_up TEXT NOT NULL, note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS requests_due ON visitor_requests(status,follow_up);
CREATE TABLE IF NOT EXISTS visitor_limits (bucket TEXT PRIMARY KEY, window INTEGER NOT NULL, hits INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS public_business_info (id INTEGER PRIMARY KEY CHECK(id=1), content TEXT NOT NULL);
ALTER TABLE orders ADD COLUMN request_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_request_key ON orders(request_key);
