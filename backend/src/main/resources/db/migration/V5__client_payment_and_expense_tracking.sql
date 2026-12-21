-- Support direct client payments and client-scoped project expense tracking
ALTER TABLE payments ADD COLUMN client_id UUID REFERENCES clients(id) ON DELETE CASCADE;
ALTER TABLE payments ALTER COLUMN invoice_id DROP NOT NULL;
CREATE INDEX idx_payments_client ON payments(client_id);

-- Backfill client_id for existing invoice-linked payments
UPDATE payments
SET client_id = (SELECT i.client_id FROM invoices i WHERE i.id = payments.invoice_id)
WHERE invoice_id IS NOT NULL AND client_id IS NULL;

ALTER TABLE expenses ADD COLUMN client_id UUID REFERENCES clients(id) ON DELETE CASCADE;
CREATE INDEX idx_expenses_client ON expenses(client_id);

-- Backfill client_id for existing project-linked expenses
UPDATE expenses
SET client_id = (SELECT p.client_id FROM projects p WHERE p.id = expenses.project_id)
WHERE project_id IS NOT NULL AND client_id IS NULL;

