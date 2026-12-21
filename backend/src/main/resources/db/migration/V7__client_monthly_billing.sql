-- Support recurring Monthly Paid (product/subscription) clients alongside One-Time fixed agreements
ALTER TABLE clients ADD COLUMN billing_type VARCHAR(30) NOT NULL DEFAULT 'ONE_TIME';
ALTER TABLE clients ADD COLUMN monthly_amount NUMERIC(19, 4);

