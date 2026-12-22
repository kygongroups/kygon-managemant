-- Allow Admin to explicitly control which clients (and their projects) are visible to Managers and Employees
ALTER TABLE clients ADD COLUMN visible_to_manager BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE clients ADD COLUMN visible_to_employee BOOLEAN NOT NULL DEFAULT FALSE;

