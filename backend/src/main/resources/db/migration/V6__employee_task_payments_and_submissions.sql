-- Owner-controlled employee task assignment, submission review, and payable tracking
ALTER TABLE tasks ALTER COLUMN project_id DROP NOT NULL;

ALTER TABLE tasks ADD COLUMN requirements TEXT;
ALTER TABLE tasks ADD COLUMN task_amount NUMERIC(19, 4) NOT NULL DEFAULT 0;
ALTER TABLE tasks ADD COLUMN payment_status VARCHAR(40) NOT NULL DEFAULT 'NOT_SUBMITTED';
ALTER TABLE tasks ADD COLUMN submission_notes TEXT;
ALTER TABLE tasks ADD COLUMN submitted_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE tasks ADD COLUMN submitted_by_id UUID REFERENCES users(id);
ALTER TABLE tasks ADD COLUMN reviewed_by_id UUID REFERENCES users(id);
ALTER TABLE tasks ADD COLUMN reviewed_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE tasks ADD COLUMN review_comment TEXT;
ALTER TABLE tasks ADD COLUMN approved_payment_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE tasks ADD COLUMN paid_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE tasks ADD COLUMN payment_reference VARCHAR(120);

CREATE INDEX idx_tasks_payment_status ON tasks(payment_status);

CREATE TABLE employee_task_payments (
    id UUID PRIMARY KEY,
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    amount NUMERIC(19, 4) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'APPROVED',
    approved_by_id UUID REFERENCES users(id),
    approved_at TIMESTAMP WITH TIME ZONE NOT NULL,
    paid_by_id UUID REFERENCES users(id),
    paid_at TIMESTAMP WITH TIME ZONE,
    payment_method VARCHAR(50),
    payment_reference VARCHAR(120),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_employee_task_payment UNIQUE (task_id, employee_id)
);

CREATE INDEX idx_emp_task_pay_employee ON employee_task_payments(employee_id);
CREATE INDEX idx_emp_task_pay_status ON employee_task_payments(status);

