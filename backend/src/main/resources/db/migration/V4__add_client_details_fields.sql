-- Add detailed client onboarding fields for direct client tracking without portal login
ALTER TABLE clients ADD COLUMN client_name VARCHAR(150);
ALTER TABLE clients ADD COLUMN client_work VARCHAR(200);
ALTER TABLE clients ADD COLUMN service_type VARCHAR(100);
ALTER TABLE clients ADD COLUMN agreed_amount NUMERIC(19, 4);
