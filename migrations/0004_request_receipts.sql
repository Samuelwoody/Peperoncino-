ALTER TABLE visitor_requests ADD COLUMN receipt_state TEXT NOT NULL DEFAULT 'pendiente';
ALTER TABLE visitor_requests ADD COLUMN receipt_started TEXT;
