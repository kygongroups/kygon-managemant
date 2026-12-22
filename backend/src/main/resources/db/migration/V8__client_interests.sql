-- Client Interest / Enquiry Management
CREATE TABLE client_interests (
    id UUID PRIMARY KEY,
    client_name VARCHAR(200) NOT NULL,
    work_required VARCHAR(255) NOT NULL,
    address TEXT,
    contact_number VARCHAR(50) NOT NULL,
    service_category VARCHAR(100),
    date_added DATE NOT NULL,
    follow_up_date DATE,
    status VARCHAR(40) NOT NULL DEFAULT 'NEW',
    remarks TEXT,
    assigned_manager_id UUID REFERENCES employees(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_client_interests_status ON client_interests(status);
CREATE INDEX idx_client_interests_date_added ON client_interests(date_added);
CREATE INDEX idx_client_interests_follow_up ON client_interests(follow_up_date);

CREATE TABLE client_interest_notes (
    id UUID PRIMARY KEY,
    client_interest_id UUID NOT NULL REFERENCES client_interests(id) ON DELETE CASCADE,
    note TEXT NOT NULL,
    follow_up_date DATE,
    logged_by_id UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_client_interest_notes_enquiry ON client_interest_notes(client_interest_id);
