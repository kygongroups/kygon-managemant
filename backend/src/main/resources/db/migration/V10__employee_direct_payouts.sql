-- Allow direct employee/manager payouts managed from Employee Directory in addition to task-linked payouts
ALTER TABLE employee_task_payments ALTER COLUMN task_id DROP NOT NULL;
ALTER TABLE employee_task_payments ADD COLUMN title VARCHAR(200);

