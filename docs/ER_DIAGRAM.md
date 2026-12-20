# Kygon Management System — Entity Relationship Diagram

```mermaid
erDiagram
    company ||--o{ departments : has
    departments ||--o{ employees : contains
    designations ||--o{ employees : defines
    users ||--o| employees : links_to
    users ||--o| clients : portal_user
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : assigned_to
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : granted_by
    users ||--o{ refresh_tokens : owns

    employees ||--o{ employee_documents : has
    employees ||--o{ employees : reports_to

    clients ||--o{ client_contacts : has
    clients ||--o{ projects : commissions
    clients ||--o{ invoices : billed_to
    employees ||--o{ clients : account_manager
    employees ||--o{ leads : assigned_to
    leads ||--o{ lead_activities : tracks
    leads ||--o{ proposals : generates
    clients ||--o{ proposals : receives

    departments ||--o{ projects : owns
    employees ||--o{ projects : manages
    projects ||--o{ project_members : includes
    employees ||--o{ project_members : participates
    projects ||--o{ milestones : tracks
    projects ||--o{ project_comments : has
    users ||--o{ project_comments : authors

    projects ||--o{ tasks : contains
    tasks ||--o{ task_assignees : assigned_to
    employees ||--o{ task_assignees : works_on
    tasks ||--o{ task_comments : has
    tasks ||--o{ task_attachments : has
    tasks ||--o{ task_history :
     logs

    invoices ||--o{ invoice_items : line_items
    invoices ||--o{ payments : receives
    projects ||--o{ invoices : associated_with
    projects ||--o{ expenses : incurs
    departments ||--o{ expenses : incurs

    employees ||--o{ attendance : logs
    employees ||--o{ leave_requests : submits
    users ||--o{ leave_requests : reviews

    employees ||--o{ daily_work_reports : submits
    projects ||--o{ daily_work_reports : references
    tasks ||--o{ daily_work_reports : references
    daily_work_reports ||--o{ work_report_comments : has

    documents ||--o{ document_versions : versions
    users ||--o{ documents : uploads
    users ||--o{ notifications : receives
    users ||--o{ audit_logs : triggers
```

