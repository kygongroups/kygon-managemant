-- Kygon Management System - Core Seed Data
-- Note: Demo account password for all seeded accounts is 'Kygon@2026' (BCrypt hashed)

INSERT INTO roles (id, name, description, created_at) VALUES
('11111111-1111-1111-1111-111111111101', 'SUPER_ADMIN', 'Complete company management access', CURRENT_TIMESTAMP),
('11111111-1111-1111-1111-111111111102', 'MANAGER', 'Department and project team management', CURRENT_TIMESTAMP),
('11111111-1111-1111-1111-111111111103', 'EMPLOYEE', 'Employee workspace and task execution', CURRENT_TIMESTAMP),
('11111111-1111-1111-1111-111111111104', 'CLIENT', 'Dedicated client portal access', CURRENT_TIMESTAMP);

INSERT INTO permissions (id, code, module, description) VALUES
('22222222-2222-2222-2222-222222222201', 'USER_MANAGE', 'ADMIN', 'Manage users and roles'),
('22222222-2222-2222-2222-222222222202', 'EMPLOYEE_MANAGE', 'EMPLOYEE', 'Create and update employees'),
('22222222-2222-2222-2222-222222222203', 'DEPARTMENT_MANAGE', 'DEPARTMENT', 'Manage departments'),
('22222222-2222-2222-2222-222222222204', 'PROJECT_MANAGE', 'PROJECT', 'Create and manage projects'),
('22222222-2222-2222-2222-222222222205', 'TASK_MANAGE', 'TASK', 'Create and update tasks'),
('22222222-2222-2222-2222-222222222206', 'CRM_MANAGE', 'CRM', 'Manage clients, leads, and proposals'),
('22222222-2222-2222-2222-222222222207', 'FINANCE_MANAGE', 'FINANCE', 'Manage invoices, payments, and expenses'),
('22222222-2222-2222-2222-222222222208', 'HR_MANAGE', 'HR', 'Approve leaves and manage attendance'),
('22222222-2222-2222-2222-222222222209', 'DOCUMENT_MANAGE', 'DOCUMENT', 'Upload and manage documents'),
('22222222-2222-2222-2222-222222222210', 'REPORT_VIEW', 'REPORT', 'View analytics and export reports'),
('22222222-2222-2222-2222-222222222211', 'AUDIT_VIEW', 'AUDIT', 'View system audit logs');

-- Super Admin gets all permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT '11111111-1111-1111-1111-111111111101', id FROM permissions;

-- Manager permissions
INSERT INTO role_permissions (role_id, permission_id) VALUES
('11111111-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222204'),
('11111111-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222205'),
('11111111-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222208'),
('11111111-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222209'),
('11111111-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222210');

-- Company Profile
INSERT INTO company (id, name, legal_name, email, phone, website, address, currency_code, timezone, fiscal_year_start_month, created_at, updated_at)
VALUES ('33333333-3333-3333-3333-333333333301', 'Kygon', 'Kygon Enterprise Solutions Pvt Ltd', 'contact@kygon.com', '+1-555-0100', 'https://kygon.com', '100 Enterprise Way, Suite 400', 'USD', 'UTC', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Designations
INSERT INTO designations (id, title, level, description, created_at) VALUES
('44444444-4444-4444-4444-444444444401', 'Chief Executive Officer', 'EXECUTIVE', 'Company executive leadership', CURRENT_TIMESTAMP),
('44444444-4444-4444-4444-444444444402', 'Engineering Manager', 'MANAGER', 'Leads engineering delivery teams', CURRENT_TIMESTAMP),
('44444444-4444-4444-4444-444444444403', 'Senior Software Engineer', 'SENIOR', 'Full-stack enterprise software engineer', CURRENT_TIMESTAMP),
('44444444-4444-4444-4444-444444444404', 'Operations Specialist', 'MID', 'Business operations and client coordination', CURRENT_TIMESTAMP);

-- Departments
INSERT INTO departments (id, name, code, description, active, created_at, updated_at) VALUES
('55555555-5555-5555-5555-555555555501', 'Executive & Administration', 'EXEC', 'Company governance, finance, and administration', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('55555555-5555-5555-5555-555555555502', 'Engineering', 'ENG', 'Software architecture, development, and DevOps', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('55555555-5555-5555-5555-555555555503', 'Client Success & CRM', 'CRM', 'Sales pipeline, client onboarding, and account management', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Seeded Users (password: Kygon@2026)
INSERT INTO users (id, email, password_hash, full_name, phone, active, created_at, updated_at) VALUES
('66666666-6666-6666-6666-666666666601', 'admin@kygon.com', '$2a$10$8K1p/a0dL1LXMIgoEDFrwOfMQ1j/h9f6tU3jW8K4E3Z3V2x2Q2f9y', 'Elena Vance', '+1-555-0101', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('66666666-6666-6666-6666-666666666602', 'manager@kygon.com', '$2a$10$8K1p/a0dL1LXMIgoEDFrwOfMQ1j/h9f6tU3jW8K4E3Z3V2x2Q2f9y', 'Marcus Sterling', '+1-555-0102', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('66666666-6666-6666-6666-666666666603', 'employee@kygon.com', '$2a$10$8K1p/a0dL1LXMIgoEDFrwOfMQ1j/h9f6tU3jW8K4E3Z3V2x2Q2f9y', 'Aarav Mehta', '+1-555-0103', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('66666666-6666-6666-6666-666666666604', 'client@acme.com', '$2a$10$8K1p/a0dL1LXMIgoEDFrwOfMQ1j/h9f6tU3jW8K4E3Z3V2x2Q2f9y', 'Sophia Laurent', '+1-555-0199', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO user_roles (user_id, role_id) VALUES
('66666666-6666-6666-6666-666666666601', '11111111-1111-1111-1111-111111111101'),
('66666666-6666-6666-6666-666666666602', '11111111-1111-1111-1111-111111111102'),
('66666666-6666-6666-6666-666666666603', '11111111-1111-1111-1111-111111111103'),
('66666666-6666-6666-6666-666666666604', '11111111-1111-1111-1111-111111111104');

-- Employees
INSERT INTO employees (id, employee_code, user_id, department_id, designation_id, first_name, last_name, email, phone, joining_date, employment_status, employment_type, leave_balance, created_at, updated_at) VALUES
('77777777-7777-7777-7777-777777777701', 'KYG-001', '66666666-6666-6666-6666-666666666601', '55555555-5555-5555-5555-555555555501', '44444444-4444-4444-4444-444444444401', 'Elena', 'Vance', 'admin@kygon.com', '+1-555-0101', '2024-01-15', 'ACTIVE', 'FULL_TIME', 24, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('77777777-7777-7777-7777-777777777702', 'KYG-002', '66666666-6666-6666-6666-666666666602', '55555555-5555-5555-5555-555555555502', '44444444-4444-4444-4444-444444444402', 'Marcus', 'Sterling', 'manager@kygon.com', '+1-555-0102', '2024-03-01', 'ACTIVE', 'FULL_TIME', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('77777777-7777-7777-7777-777777777703', 'KYG-003', '66666666-6666-6666-6666-666666666603', '55555555-5555-5555-5555-555555555502', '44444444-4444-4444-4444-444444444403', 'Aarav', 'Mehta', 'employee@kygon.com', '+1-555-0103', '2024-06-10', 'ACTIVE', 'FULL_TIME', 18, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

UPDATE employees SET reporting_manager_id = '77777777-7777-7777-7777-777777777702' WHERE id = '77777777-7777-7777-7777-777777777703';
UPDATE departments SET head_employee_id = '77777777-7777-7777-7777-777777777701' WHERE id = '55555555-5555-5555-5555-555555555501';
UPDATE departments SET head_employee_id = '77777777-7777-7777-7777-777777777702' WHERE id = '55555555-5555-5555-5555-555555555502';

-- Client
INSERT INTO clients (id, user_id, company_name, industry, email, phone, website, account_manager_id, requirements, status, created_at, updated_at) VALUES
('88888888-8888-8888-8888-888888888801', '66666666-6666-6666-6666-666666666604', 'Acme Global Corp', 'FinTech', 'client@acme.com', '+1-555-0199', 'https://acme.example.com', '77777777-7777-7777-7777-777777777702', 'Enterprise cloud ERP migration and analytics portal', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Project
INSERT INTO projects (id, code, name, description, client_id, department_id, project_manager_id, status, budget, progress_percent, start_date, deadline, archived, created_at, updated_at) VALUES
('99999999-9999-9999-9999-999999999901', 'PRJ-101', 'Acme Cloud ERP Rollout', 'Full-stack enterprise resource planning rollout for Acme Global Corp', '88888888-8888-8888-8888-888888888801', '55555555-5555-5555-5555-555555555502', '77777777-7777-7777-7777-777777777702', 'IN_PROGRESS', 125000.0000, 45, '2026-10-01', '2027-03-31', FALSE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO project_members (project_id, employee_id, project_role, assigned_at) VALUES
('99999999-9999-9999-9999-999999999901', '77777777-7777-7777-7777-777777777702', 'PROJECT_MANAGER', CURRENT_TIMESTAMP),
('99999999-9999-9999-9999-999999999901', '77777777-7777-7777-7777-777777777703', 'LEAD_DEVELOPER', CURRENT_TIMESTAMP);

INSERT INTO milestones (id, project_id, title, description, due_date, status, created_at) VALUES
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa01', '99999999-9999-9999-9999-999999999901', 'Phase 1: Core Architecture & Auth', 'Complete database schema and JWT security', '2026-12-30', 'COMPLETED', CURRENT_TIMESTAMP),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa02', '99999999-9999-9999-9999-999999999901', 'Phase 2: Finance & Reporting Module', 'Deliver invoicing and analytics dashboards', '2027-02-15', 'IN_PROGRESS', CURRENT_TIMESTAMP);

-- Tasks
INSERT INTO tasks (id, project_id, title, description, status, priority, due_date, estimated_hours, created_by_id, created_at, updated_at) VALUES
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb01', '99999999-9999-9999-9999-999999999901', 'Implement Invoice PDF Export', 'Add server-side formatted CSV and print-ready invoice export', 'IN_PROGRESS', 'HIGH', '2026-12-28', 12.00, '66666666-6666-6666-6666-666666666602', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb02', '99999999-9999-9999-9999-999999999901', 'Configure Role Permissions Matrix', 'Verify RBAC enforcement across all endpoints', 'COMPLETED', 'URGENT', '2026-12-18', 8.00, '66666666-6666-6666-6666-666666666602', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO task_assignees (task_id, employee_id) VALUES
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb01', '77777777-7777-7777-7777-777777777703'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb02', '77777777-7777-7777-7777-777777777703');

-- Invoice & Payment
INSERT INTO invoices (id, invoice_number, client_id, project_id, invoice_date, due_date, subtotal, tax_amount, discount_amount, total_amount, paid_amount, outstanding_amount, payment_status, notes, created_at, updated_at) VALUES
('cccccccc-cccc-cccc-cccc-cccccccccc01', 'INV-2026-001', '88888888-8888-8888-8888-888888888801', '99999999-9999-9999-9999-999999999901', '2026-12-01', '2026-12-31', 40000.0000, 4000.0000, 0.0000, 44000.0000, 25000.0000, 19000.0000, 'PARTIALLY_PAID', 'Milestone 1 & 2 Retainer', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO invoice_items (id, invoice_id, description, quantity, unit_price, line_total) VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd01', 'cccccccc-cccc-cccc-cccc-cccccccccc01', 'Enterprise Architecture & Discovery', 1.00, 40000.0000, 40000.0000);

INSERT INTO payments (id, invoice_id, receipt_number, amount, payment_date, payment_method, reference_number, recorded_by_id, created_at) VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01', 'cccccccc-cccc-cccc-cccc-cccccccccc01', 'RCPT-2026-001', 25000.0000, '2026-12-05', 'WIRE_TRANSFER', 'TXN-984321', '66666666-6666-6666-6666-666666666601', CURRENT_TIMESTAMP);

-- Expense
INSERT INTO expenses (id, title, category, amount, expense_date, project_id, department_id, vendor, recorded_by_id, created_at) VALUES
('ffffffff-ffff-ffff-ffff-ffffffffff01', 'Cloud Infrastructure & Supabase Cluster', 'INFRASTRUCTURE', 1450.0000, '2026-12-10', '99999999-9999-9999-9999-999999999901', '55555555-5555-5555-5555-555555555502', 'AWS & Supabase', '66666666-6666-6666-6666-666666666601', CURRENT_TIMESTAMP);

-- Holiday
INSERT INTO holidays (id, name, holiday_date, description, created_at) VALUES
('12121212-1212-1212-1212-121212121201', 'New Year Day', '2027-01-01', 'Company-wide New Year holiday', CURRENT_TIMESTAMP);

