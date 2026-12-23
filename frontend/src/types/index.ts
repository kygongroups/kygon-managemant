export type RoleName = 'SUPER_ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  timestamp: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  avatarUrl?: string;
  roles: RoleName[];
  permissions: string[];
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: UserDto;
}

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  active: boolean;
  lastLoginAt?: string;
  createdAt: string;
  roles: RoleName[];
}

export interface RoleDto {
  id: string;
  name: RoleName;
  description: string;
  permissions: string[];
}

export interface Permission {
  id: string;
  code: string;
  module: string;
  description: string;
}

export interface Company {
  id: string;
  name: string;
  legalName?: string;
  email?: string;
  phone?: string;
  website?: string;
  address?: string;
  logoUrl?: string;
  taxId?: string;
  currencyCode: string;
  timezone: string;
  fiscalYearStartMonth: number;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description?: string;
  headEmployeeId?: string;
  headEmployeeName?: string;
  active: boolean;
  memberCount: number;
  createdAt: string;
}

export interface DepartmentDetail extends Department {
  members: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
    employmentStatus: string;
  }>;
}

export interface Designation {
  id: string;
  title: string;
  level?: string;
  description?: string;
  createdAt: string;
}

export interface Employee {
  id: string;
  employeeCode: string;
  userId?: string;
  departmentId?: string;
  departmentName?: string;
  designationId?: string;
  designationTitle?: string;
  reportingManagerId?: string;
  reportingManagerName?: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone?: string;
  profilePhotoUrl?: string;
  joiningDate: string;
  employmentStatus: string;
  employmentType: string;
  salary?: number;
  paidAmount?: number;
  pendingPayoutAmount?: number;
  totalEarned?: number;
  payoutCount?: number;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  workHistory?: string;
  leaveBalance: number;
  createdAt: string;
}

export interface EmployeeSummary {
  id: string;
  userId?: string;
  employeeCode: string;
  fullName: string;
  email: string;
  departmentId?: string;
  departmentName?: string;
}

export interface EmployeeDocument {
  id: string;
  employeeId: string;
  title: string;
  fileName: string;
  contentType?: string;
  fileSize: number;
  uploadedAt: string;
}

export interface ClientContact {
  id: string;
  clientId: string;
  name: string;
  role?: string;
  email?: string;
  phone?: string;
  primary: boolean;
  createdAt: string;
}

export type BillingType = 'ONE_TIME' | 'MONTHLY';

export interface Client {
  id: string;
  userId?: string;
  companyName: string;
  clientName?: string;
  clientWork?: string;
  serviceType?: string;
  billingType?: BillingType | string;
  monthlyAmount?: number;
  agreedAmount?: number;
  currentMonthReceived?: number;
  amountReceived?: number;
  remainingBalance?: number;
  totalProjectCost?: number;
  expectedProfit?: number;
  realizedCashPosition?: number;
  paymentCount?: number;
  expenseCount?: number;
  industry?: string;
  email: string;
  phone?: string;
  website?: string;
  address?: string;
  accountManagerId?: string;
  accountManagerName?: string;
  accountManagerEmail?: string;
  requirements?: string;
  status: string;
  visibleToManager?: boolean;
  visibleToEmployee?: boolean;
  contacts: ClientContact[];
  createdAt: string;
}

export type LeadStage =
  | 'NEW'
  | 'CONTACTED'
  | 'DISCUSSION'
  | 'PROPOSAL_SENT'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST';

export interface Lead {
  id: string;
  title: string;
  companyName: string;
  contactName: string;
  contactEmail?: string;
  contactPhone?: string;
  stage: LeadStage;
  estimatedValue?: number;
  source?: string;
  assignedToId?: string;
  assignedToName?: string;
  convertedClientId?: string;
  notes?: string;
  nextFollowUp?: string;
  createdAt: string;
}

export interface LeadActivity {
  id: string;
  leadId: string;
  activityType: string;
  summary: string;
  loggedById?: string;
  loggedByName?: string;
  activityDate: string;
}

export interface Proposal {
  id: string;
  leadId?: string;
  leadTitle?: string;
  clientId?: string;
  clientName?: string;
  title: string;
  amount: number;
  status: string;
  validUntil?: string;
  summary?: string;
  createdAt: string;
}

export type ProjectStatus =
  | 'PLANNING'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'UNDER_REVIEW'
  | 'COMPLETED'
  | 'CANCELLED';

export interface Project {
  id: string;
  code: string;
  name: string;
  description?: string;
  clientId?: string;
  clientName?: string;
  departmentId?: string;
  departmentName?: string;
  projectManagerId?: string;
  projectManagerName?: string;
  status: ProjectStatus;
  budget?: number;
  progressPercent: number;
  startDate?: string;
  deadline?: string;
  archived: boolean;
  memberCount: number;
  createdAt: string;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  dueDate?: string;
  status: string;
  completedAt?: string;
  createdAt: string;
}

export interface ProjectDetail {
  project: Project;
  members: Array<{
    employeeId: string;
    employeeCode?: string;
    fullName: string;
    email?: string;
    projectRole: string;
    assignedAt: string;
  }>;
  milestones: Milestone[];
  comments: Array<{
    id: string;
    projectId: string;
    authorId: string;
    authorName: string;
    content: string;
    createdAt: string;
  }>;
}

export type TaskStatus =
  | 'TODO'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'UNDER_REVIEW'
  | 'REVISION_REQUIRED'
  | 'COMPLETED'
  | 'BLOCKED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TaskPaymentStatus =
  | 'NOT_SUBMITTED'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'REVISION_REQUIRED'
  | 'APPROVED'
  | 'PAYMENT_PENDING'
  | 'PAID';

export interface Task {
  id: string;
  projectId?: string;
  projectCode?: string;
  projectName?: string;
  title: string;
  description?: string;
  requirements?: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string;
  overdue: boolean;
  estimatedHours?: number;
  taskAmount?: number;
  paymentStatus?: TaskPaymentStatus;
  submissionNotes?: string;
  submittedAt?: string;
  reviewedAt?: string;
  reviewComment?: string;
  approvedPaymentAt?: string;
  paidAt?: string;
  paymentReference?: string;
  attachmentCount?: number;
  assignees: Array<{
    employeeId: string;
    employeeCode?: string;
    fullName: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeTaskPayment {
  id: string;
  taskId: string;
  taskTitle: string;
  taskDueDate?: string;
  employeeId: string;
  employeeCode?: string;
  employeeName: string;
  amount: number;
  status: string;
  approvedAt: string;
  paidAt?: string;
  paymentMethod?: string;
  paymentReference?: string;
  notes?: string;
  createdAt: string;
}

export interface EmployeeTaskSummary {
  employeeId: string;
  employeeCode?: string;
  fullName: string;
  email: string;
  employmentStatus: string;
  assignedTaskCount: number;
  pendingReviewCount: number;
  completedTaskCount: number;
  approvedPendingAmount: number;
  paidAmount: number;
  tasks: Task[];
  payments: EmployeeTaskPayment[];
}

export interface EmployeePayoutItem {
  id: string;
  taskId?: string;
  title: string;
  amount: number;
  status: string;
  approvedAt: string;
  paidAt?: string;
  paymentMethod?: string;
  paymentReference?: string;
  notes?: string;
  createdAt: string;
}

export interface EmployeePayoutOverview {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  paidAmount: number;
  pendingPayoutAmount: number;
  totalEarned: number;
  payoutCount: number;
  payouts: EmployeePayoutItem[];
}

export interface OwnerTaskPaymentsOverview {
  payableTasksCount: number;
  totalAssignedValue: number;
  pendingReviewCount: number;
  pendingReviewValue: number;
  approvedPayableValue: number;
  totalPaidValue: number;
  tasks: Task[];
  payments: EmployeeTaskPayment[];
  employeeSummaries: EmployeeTaskSummary[];
}

export interface EmployeeMyPayments {
  employeeId: string;
  employeeCode?: string;
  fullName: string;
  totalAssignedAmount: number;
  totalApprovedPayable: number;
  totalPaid: number;
  payments: EmployeeTaskPayment[];
}

export interface TaskDetail {
  task: Task;
  comments: Array<{
    id: string;
    taskId: string;
    authorId: string;
    authorName: string;
    content: string;
    createdAt: string;
  }>;
  attachments: Array<{
    id: string;
    taskId: string;
    fileName: string;
    contentType?: string;
    fileSize: number;
    uploadedAt: string;
  }>;
  history: Array<{
    id: string;
    fieldName: string;
    oldValue?: string;
    newValue?: string;
    changedByName: string;
    changedAt: string;
  }>;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientName?: string;
  projectId?: string;
  projectName?: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentStatus: string;
  notes?: string;
  createdAt: string;
}

export interface InvoiceItem {
  id: string;
  invoiceId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Payment {
  id: string;
  invoiceId?: string;
  invoiceNumber?: string;
  clientId?: string;
  clientName?: string;
  receiptNumber: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  referenceNumber?: string;
  notes?: string;
  createdAt: string;
}

export interface InvoiceDetail {
  invoice: Invoice;
  items: InvoiceItem[];
  payments: Payment[];
}

export interface Expense {
  id: string;
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  clientId?: string;
  clientName?: string;
  projectId?: string;
  projectName?: string;
  departmentId?: string;
  departmentName?: string;
  vendor?: string;
  notes?: string;
  createdAt: string;
}

export interface FinanceSummary {
  totalInvoiced: number;
  totalCollected: number;
  totalOutstanding: number;
  totalExpenses: number;
  netCashFlow: number;
  totalAgreedAmount: number;
  monthlyRecurringTotal?: number;
  totalRemainingBalance: number;
  totalExpectedProfit: number;
  invoiceCount: number;
  overdueCount: number;
}

export interface ClientFinancialMetrics {
  billingType?: string;
  monthlyAmount?: number;
  agreedAmount: number;
  currentMonthReceived?: number;
  amountReceived: number;
  remainingBalance: number;
  totalProjectCost: number;
  expectedProfit: number;
  realizedCashPosition: number;
  paymentCount: number;
  expenseCount: number;
}

export interface ClientFinancialDetail {
  clientId: string;
  companyName: string;
  clientName?: string;
  serviceType?: string;
  billingType?: string;
  monthlyAmount?: number;
  metrics: ClientFinancialMetrics;
  payments: Payment[];
  expenses: Expense[];
}

export interface ClientFinancialOverviewRow {
  clientId: string;
  companyName: string;
  clientName?: string;
  serviceType?: string;
  billingType?: string;
  monthlyAmount?: number;
  currentMonthReceived?: number;
  status: string;
  agreedAmount: number;
  amountReceived: number;
  remainingBalance: number;
  totalProjectCost: number;
  expectedProfit: number;
  realizedCashPosition: number;
  paymentCount: number;
  expenseCount: number;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeCode?: string;
  employeeName: string;
  workDate: string;
  checkInAt?: string;
  checkOutAt?: string;
  hoursWorked?: number;
  status: string;
  notes?: string;
}

export interface TodayAttendanceStatus {
  workDate: string;
  myAttendance?: AttendanceRecord;
  teamPresentCount: number;
  totalStaffCount: number;
}

export interface AttendanceSummary {
  year: number;
  month: number;
  totalRecords: number;
  presentDays: number;
  halfDays: number;
  lateDays: number;
  totalHoursWorked: number;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeCode?: string;
  employeeName: string;
  leaveBalance: number;
  leaveType: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: string;
  reviewedByName?: string;
  reviewComment?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface Holiday {
  id: string;
  name: string;
  holidayDate: string;
  description?: string;
  createdAt: string;
}

export interface DailyWorkReport {
  id: string;
  employeeId: string;
  employeeCode?: string;
  employeeName: string;
  reportDate: string;
  projectId?: string;
  projectName?: string;
  taskId?: string;
  taskTitle?: string;
  completedWork: string;
  pendingWork?: string;
  workDescription: string;
  timeSpentHours: number;
  challenges?: string;
  nextWorkingPlan?: string;
  status: string;
  reviewedByName?: string;
  comments: Array<{
    id: string;
    reportId: string;
    authorId: string;
    authorName: string;
    content: string;
    createdAt: string;
  }>;
  createdAt: string;
}

export interface DocumentItem {
  id: string;
  title: string;
  category: string;
  entityType?: string;
  entityId?: string;
  accessScope: string;
  archived: boolean;
  currentVersion: number;
  fileName?: string;
  fileSize: number;
  contentType?: string;
  uploadedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersion {
  id: string;
  versionNumber: number;
  fileName: string;
  contentType?: string;
  fileSize: number;
  uploadedByName: string;
  uploadedAt: string;
}

export interface NotificationItem {
  id: string;
  recipientUserId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorUserId?: string;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: string;
  createdAt: string;
}


export type ClientInterestStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'INTERESTED'
  | 'FOLLOW_UP_REQUIRED'
  | 'CONVERTED'
  | 'NOT_INTERESTED'
  | 'ALREADY_WEBSITE_ACTIVE'
  | 'ALREADY_WEBSITE_INACTIVE'
  | 'CALL_NOT_ATTENDED';

export interface ClientInterest {
  id: string;
  clientName: string;
  workRequired: string;
  address?: string;
  contactNumber: string;
  serviceCategory?: string;
  dateAdded: string;
  followUpDate?: string;
  status: ClientInterestStatus;
  remarks?: string;
  assignedManagerId?: string;
  assignedManagerName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientInterestNote {
  id: string;
  clientInterestId: string;
  note: string;
  followUpDate?: string;
  loggedByName?: string;
  createdAt: string;
}

export interface ClientInterestSummary {
  totalLeads: number;
  contactedLeads: number;
  pendingFollowUps: number;
  convertedClients: number;
}

export interface ClientInterestListResponse {
  items: ClientInterest[];
  summary: ClientInterestSummary;
}
