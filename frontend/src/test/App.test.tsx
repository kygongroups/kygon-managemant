import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginPage } from '@/pages/auth/LoginPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { KygonLogo } from '@/components/common/KygonLogo';
import { Button, PasswordInput } from '@/components/ui';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { ClientDetailPage } from '@/modules/clients/ClientDetailPage';
import { ClientsPage } from '@/modules/clients/ClientsPage';
import { ProjectsPage } from '@/modules/projects/ProjectsPage';
import { EmployeesPage } from '@/modules/employees/EmployeesPage';
import { AppShell } from '@/components/layout/AppShell';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { ManagerDashboardPage } from '@/pages/manager/ManagerDashboardPage';
import { OwnerTaskPaymentsPage } from '@/modules/tasks/OwnerTaskPaymentsPage';
import { EmployeeDashboardPage } from '@/pages/employee/EmployeeDashboardPage';
import { authService } from '@/services/authService';
import { clientService } from '@/services/clientService';
import { departmentService } from '@/services/departmentService';
import { employeeService } from '@/services/employeeService';
import { notificationService } from '@/services/notificationService';
import { projectService } from '@/services/projectService';
import { taskService } from '@/services/taskService';
import { tokenStorage } from '@/services/apiClient';

function renderWithProviders(ui: React.ReactElement, initialEntries = ['/login']) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

describe('Kygon Frontend Core UI & Security', () => {
  beforeEach(() => {
    tokenStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders Primary Red button and semantic status badges', () => {
    render(
      <div>
        <Button>Save Changes</Button>
        <StatusBadge value="COMPLETED" />
        <StatusBadge value="OVERDUE" />
      </div>
    );
    const btn = screen.getByRole('button', { name: /save changes/i });
    expect(btn.className).toContain('bg-[#DC2626]');
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
  });

  it('validates login form and logs in through authService', async () => {
    const loginSpy = vi.spyOn(authService, 'login').mockResolvedValue({
      accessToken: 'jwt-access',
      refreshToken: 'jwt-refresh',
      user: {
        id: '1',
        email: 'admin@kygon.com',
        fullName: 'Kygon Admin',
        roles: ['SUPER_ADMIN'],
        permissions: ['USER_MANAGE'],
      },
    });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Admin Workspace</div>} />
      </Routes>
    );

    fireEvent.change(screen.getByLabelText(/work email/i), { target: { value: 'admin@kygon.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'TestPass@2026' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith('admin@kygon.com', 'TestPass@2026');
    });
  });

  it('redirects unauthenticated users to /login on protected routes', () => {
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<div>Login Screen</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<div>Secret Dashboard</div>} />
        </Route>
      </Routes>,
      ['/dashboard']
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('enforces role-based route protection against client users accessing admin settings', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'c1',
      email: 'client@acme.com',
      fullName: 'Sophia Laurent',
      roles: ['CLIENT'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'c1',
      email: 'client@acme.com',
      fullName: 'Sophia Laurent',
      roles: ['CLIENT'],
      permissions: [],
    });

    renderWithProviders(
      <Routes>
        <Route path="/dashboard" element={<div>Client Portal</div>} />
        <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />}>
          <Route path="/settings" element={<div>Super Admin Settings</div>} />
        </Route>
      </Routes>,
      ['/settings']
    );

    await waitFor(() => {
      expect(screen.getByText('Client Portal')).toBeInTheDocument();
      expect(screen.queryByText('Super Admin Settings')).not.toBeInTheDocument();
    });
  });

  it('renders ClientDetailPage with calculated financials, payment history, expense history, and admin actions', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['CLIENT_MANAGE'],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['CLIENT_MANAGE'],
    });

    vi.spyOn(projectService, 'list').mockResolvedValue([]);
    vi.spyOn(clientService, 'getById').mockResolvedValue({
      id: 'client-1',
      companyName: 'Gamma Enterprises',
      clientName: 'Alice Gamma',
      clientWork: 'ERP Modernization',
      serviceType: 'FULL_STACK',
      agreedAmount: 100000,
      amountReceived: 65000,
      remainingBalance: 35000,
      totalProjectCost: 40000,
      expectedProfit: 60000,
      realizedCashPosition: 25000,
      paymentCount: 2,
      expenseCount: 2,
      email: 'alice@gamma.example',
      status: 'ACTIVE',
      contacts: [],
      createdAt: '2026-12-01T00:00:00Z',
    });

    vi.spyOn(clientService, 'getFinancials').mockResolvedValue({
      clientId: 'client-1',
      companyName: 'Gamma Enterprises',
      clientName: 'Alice Gamma',
      serviceType: 'FULL_STACK',
      metrics: {
        agreedAmount: 100000,
        amountReceived: 65000,
        remainingBalance: 35000,
        totalProjectCost: 40000,
        expectedProfit: 60000,
        realizedCashPosition: 25000,
        paymentCount: 2,
        expenseCount: 2,
      },
      payments: [
        {
          id: 'p1',
          clientId: 'client-1',
          receiptNumber: 'RCPT-GAMMA-01',
          amount: 40000,
          paymentDate: '2026-12-10',
          paymentMethod: 'BANK_TRANSFER',
          referenceNumber: 'UTR-9911',
          notes: 'Advance retainer payment',
          createdAt: '2026-12-10T10:00:00Z',
        },
        {
          id: 'p2',
          clientId: 'client-1',
          receiptNumber: 'RCPT-GAMMA-02',
          amount: 25000,
          paymentDate: '2026-12-15',
          paymentMethod: 'UPI',
          notes: 'Phase 1 milestone payment',
          createdAt: '2026-12-15T10:00:00Z',
        },
      ],
      expenses: [
        {
          id: 'e1',
          clientId: 'client-1',
          title: 'AWS Production Hosting',
          category: 'HOSTING',
          amount: 15000,
          expenseDate: '2026-12-12',
          vendor: 'AWS',
          notes: 'Cloud infrastructure setup',
          createdAt: '2026-12-12T10:00:00Z',
        },
        {
          id: 'e2',
          clientId: 'client-1',
          title: 'Core Engineering Sprint',
          category: 'DEVELOPMENT',
          amount: 25000,
          expenseDate: '2026-12-14',
          vendor: 'Internal Team',
          notes: 'Backend and frontend build',
          createdAt: '2026-12-14T10:00:00Z',
        },
      ],
    });

    renderWithProviders(
      <Routes>
        <Route path="/clients/:id" element={<ClientDetailPage />} />
      </Routes>,
      ['/clients/client-1']
    );

    await waitFor(() => {
      expect(screen.getByText('Gamma Enterprises')).toBeInTheDocument();
      expect(screen.getByText('Agreed Amount')).toBeInTheDocument();
      expect(screen.getByText('Amount Received')).toBeInTheDocument();
      expect(screen.getByText('Remaining Balance')).toBeInTheDocument();
      expect(screen.getByText('Total Project Cost')).toBeInTheDocument();
      expect(screen.getByText('Expected Profit')).toBeInTheDocument();
      expect(screen.getByText('Realized Cash Position')).toBeInTheDocument();
      expect(screen.getByText('Payment History')).toBeInTheDocument();
      expect(screen.getByText('Project Expense History')).toBeInTheDocument();
      expect(screen.getByText('RCPT-GAMMA-01')).toBeInTheDocument();
      expect(screen.getByText('Advance retainer payment')).toBeInTheDocument();
      expect(screen.getByText('AWS Production Hosting')).toBeInTheDocument();
      expect(screen.getByText('Core Engineering Sprint')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /add payment/i }).length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: /add project expense/i })).toBeInTheDocument();
    });
  });

  it('hides payment and expense mutation controls on ClientDetailPage for CLIENT role', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'c1',
      email: 'client@acme.com',
      fullName: 'Sophia Laurent',
      roles: ['CLIENT'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'c1',
      email: 'client@acme.com',
      fullName: 'Sophia Laurent',
      roles: ['CLIENT'],
      permissions: [],
    });

    vi.spyOn(projectService, 'list').mockResolvedValue([]);
    vi.spyOn(clientService, 'getById').mockResolvedValue({
      id: 'acme-1',
      companyName: 'Acme Global Corp',
      agreedAmount: 80000,
      amountReceived: 25000,
      remainingBalance: 55000,
      totalProjectCost: 1450,
      expectedProfit: 78550,
      realizedCashPosition: 23550,
      paymentCount: 1,
      expenseCount: 1,
      email: 'client@acme.com',
      status: 'ACTIVE',
      contacts: [],
      createdAt: '2026-12-01T00:00:00Z',
    });

    vi.spyOn(clientService, 'getFinancials').mockResolvedValue({
      clientId: 'acme-1',
      companyName: 'Acme Global Corp',
      metrics: {
        agreedAmount: 80000,
        amountReceived: 25000,
        remainingBalance: 55000,
        totalProjectCost: 1450,
        expectedProfit: 78550,
        realizedCashPosition: 23550,
        paymentCount: 1,
        expenseCount: 1,
      },
      payments: [],
      expenses: [],
    });

    renderWithProviders(
      <Routes>
        <Route path="/clients/:id" element={<ClientDetailPage />} />
      </Routes>,
      ['/clients/acme-1']
    );

    await waitFor(() => {
      expect(screen.getByText('Acme Global Corp')).toBeInTheDocument();
      expect(screen.getByText('Expected Profit')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /add payment/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /add project expense/i })).not.toBeInTheDocument();
    });
  });

  it('renders Executive Command Center with Employees, Total Projects, Monthly Revenue Avg, Total Revenue, and Total Client Pay', () => {
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
    }

    renderWithProviders(
      <AdminDashboardPage
        data={{
          role: 'SUPER_ADMIN',
          metrics: {
            totalEmployees: 12,
            activeEmployees: 11,
            totalDepartments: 4,
            totalProjects: 6,
            activeProjects: 3,
            completedProjects: 2,
            pendingProjects: 1,
            totalClients: 5,
            monthlyRevenue: 45000,
            monthlyRevenueAvg: 52500,
            revenueMonthCount: 4,
            monthlyExpenses: 12000,
            totalClientPay: 210000,
            totalProjectBudget: 80000,
            totalExpenses: 30000,
            totalRevenue: 100000,
            outstandingInvoices: 15000,
            clientPendingPayments: 69000,
            clientPendingCount: 2,
            completedProjectPendingPayments: 58000,
            completedProjectPendingClientCount: 1,
            completedProjectPendingCount: 1,
            totalOutstandingClientAmount: 69000,
            totalOutstandingClientCount: 2,
            taskCompletionRate: 78,
            presentToday: 10,
            pendingLeaveApprovals: 2,
          },
          charts: {
            monthlyFinance: [],
            departmentPerformance: [],
            projectStatus: [],
            taskStatus: [],
            employeeActivity: [],
          },
          upcomingDeadlines: [],
          recentActivities: [],
        }}
      />,
      ['/dashboard']
    );

    expect(screen.getByText('Employees')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Total Projects')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('Monthly Revenue Avg')).toBeInTheDocument();
    expect(screen.getByText('₹52,500.00')).toBeInTheDocument();
    expect(screen.getByText('Total Revenue')).toBeInTheDocument();
    expect(screen.getByText('₹1,00,000.00')).toBeInTheDocument();
    expect(screen.getByText(/After Budgets \(₹80,000\.00\) & Expenses \(₹30,000\.00\)/)).toBeInTheDocument();
    expect(screen.getByText('Total Client Pay')).toBeInTheDocument();
    expect(screen.getByText('₹2,10,000.00')).toBeInTheDocument();
    expect(screen.getByText('Client Pending Payments')).toBeInTheDocument();
    expect(screen.getByText('Completed Project Pending Payments')).toBeInTheDocument();
    expect(screen.getByText('Total Outstanding Client Amount')).toBeInTheDocument();
    expect(screen.getByText('₹58,000.00')).toBeInTheDocument();
    expect(screen.getAllByText('₹69,000.00')).toHaveLength(2);
    expect(screen.queryByText('Outstanding Invoices')).not.toBeInTheDocument();
    expect(screen.queryByText('Task Completion Rate')).not.toBeInTheDocument();
    expect(screen.queryByText('Attendance Today')).not.toBeInTheDocument();
    expect(screen.queryByText('Pending Leave Requests')).not.toBeInTheDocument();
  });

  it('renders OwnerTaskPaymentsPage with assigned tasks, submissions, and payment statuses', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Owner',
      roles: ['SUPER_ADMIN'],
      permissions: ['TASK_MANAGE'],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Owner',
      roles: ['SUPER_ADMIN'],
      permissions: ['TASK_MANAGE'],
    });

    vi.spyOn(employeeService, 'listCompact').mockResolvedValue([
      {
        id: 'emp-a',
        employeeCode: 'KYG-003',
        fullName: 'Employee A',
        email: 'empa@kygon.com',
      },
    ]);
    vi.spyOn(projectService, 'list').mockResolvedValue([]);
    vi.spyOn(taskService, 'ownerPaymentsOverview').mockResolvedValue({
      payableTasksCount: 1,
      totalAssignedValue: 2000,
      pendingReviewCount: 1,
      pendingReviewValue: 2000,
      approvedPayableValue: 0,
      totalPaidValue: 0,
      tasks: [
        {
          id: 't1',
          title: 'Website Homepage Development',
          description: 'Build responsive corporate landing page',
          status: 'UNDER_REVIEW',
          priority: 'HIGH',
          dueDate: '2027-01-31',
          overdue: false,
          taskAmount: 2000,
          paymentStatus: 'SUBMITTED',
          attachmentCount: 1,
          assignees: [{ employeeId: 'emp-a', employeeCode: 'KYG-003', fullName: 'Employee A' }],
          createdAt: '2026-12-20T00:00:00Z',
          updatedAt: '2026-12-21T00:00:00Z',
        },
      ],
      payments: [],
      employeeSummaries: [],
    });

    renderWithProviders(<OwnerTaskPaymentsPage />, ['/task-payments']);

    await waitFor(() => {
      expect(screen.getByText('Owner Task Assignment & Employee Payments')).toBeInTheDocument();
      expect(screen.getByText('Website Homepage Development')).toBeInTheDocument();
      expect(screen.getByText('Employee A')).toBeInTheDocument();
      expect(screen.getAllByText('₹2,000.00').length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: /assign task & amount/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^approve$/i })).toBeInTheDocument();
    });
  });

  it('renders isolated EmployeeDashboardPage with only assigned tasks, deadlines, payment amounts, and approved payments', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'u-emp',
      email: 'empa@kygon.com',
      fullName: 'Employee A',
      roles: ['EMPLOYEE'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'u-emp',
      email: 'empa@kygon.com',
      fullName: 'Employee A',
      roles: ['EMPLOYEE'],
      permissions: [],
    });

    vi.spyOn(taskService, 'list').mockResolvedValue([
      {
        id: 't1',
        title: 'Website Homepage Development',
        description: 'Build responsive landing layout',
        requirements: 'Use Red & White branding',
        status: 'ASSIGNED',
        priority: 'HIGH',
        dueDate: '2027-01-31',
        overdue: false,
        taskAmount: 2000,
        paymentStatus: 'NOT_SUBMITTED',
        attachmentCount: 0,
        assignees: [{ employeeId: 'emp-a', employeeCode: 'KYG-003', fullName: 'Employee A' }],
        createdAt: '2026-12-20T00:00:00Z',
        updatedAt: '2026-12-20T00:00:00Z',
      },
    ]);
    vi.spyOn(taskService, 'myPayments').mockResolvedValue({
      employeeId: 'emp-a',
      employeeCode: 'KYG-003',
      fullName: 'Employee A',
      totalAssignedAmount: 2000,
      totalApprovedPayable: 1500,
      totalPaid: 3000,
      payments: [
        {
          id: 'pay-1',
          taskId: 't-old',
          taskTitle: 'API Auth Integration',
          employeeId: 'emp-a',
          employeeCode: 'KYG-003',
          employeeName: 'Employee A',
          amount: 1500,
          status: 'APPROVED',
          approvedAt: '2026-12-18T10:00:00Z',
          createdAt: '2026-12-18T10:00:00Z',
        },
      ],
    });

    renderWithProviders(<EmployeeDashboardPage />, ['/dashboard']);

    await waitFor(() => {
      expect(screen.getByText('My Assigned Tasks & Payments')).toBeInTheDocument();
      expect(screen.getByText('Website Homepage Development')).toBeInTheDocument();
      expect(screen.getByText('Build responsive landing layout')).toBeInTheDocument();
      expect(screen.getByText('₹2,000.00')).toBeInTheDocument();
      expect(screen.getByText('₹1,500.00')).toBeInTheDocument();
      expect(screen.getByText('₹3,000.00')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /submit completed task/i })).toBeInTheDocument();
      expect(screen.queryByText(/company revenue/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/clients/i)).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /my approved payments/i }));
    await waitFor(() => {
      expect(screen.getByText('API Auth Integration')).toBeInTheDocument();
    });
  });

  it('redirects EMPLOYEE role away from restricted routes like /employees and /task-payments', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'u-emp',
      email: 'empa@kygon.com',
      fullName: 'Employee A',
      roles: ['EMPLOYEE'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'u-emp',
      email: 'empa@kygon.com',
      fullName: 'Employee A',
      roles: ['EMPLOYEE'],
      permissions: [],
    });

    renderWithProviders(
      <Routes>
        <Route path="/dashboard" element={<div>Isolated Employee Workspace</div>} />
        <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER']} />}>
          <Route path="/employees" element={<div>Employee Directory</div>} />
        </Route>
      </Routes>,
      ['/employees']
    );

    await waitFor(() => {
      expect(screen.getByText('Isolated Employee Workspace')).toBeInTheDocument();
      expect(screen.queryByText('Employee Directory')).not.toBeInTheDocument();
    });
  });

  it('renders Executive Command Center with Employees, Total Projects, Monthly Revenue Avg, Total Revenue, and Total Client Pay', () => {
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
    }

    renderWithProviders(
      <AdminDashboardPage
        data={{
          role: 'SUPER_ADMIN',
          metrics: {
            totalEmployees: 12,
            activeEmployees: 11,
            totalDepartments: 4,
            totalProjects: 6,
            activeProjects: 3,
            completedProjects: 2,
            pendingProjects: 1,
            totalClients: 5,
            monthlyRevenue: 45000,
            monthlyRevenueAvg: 52500,
            revenueMonthCount: 4,
            monthlyExpenses: 12000,
            totalClientPay: 210000,
            totalProjectBudget: 80000,
            totalExpenses: 30000,
            totalRevenue: 100000,
            outstandingInvoices: 15000,
            clientPendingPayments: 69000,
            clientPendingCount: 2,
            completedProjectPendingPayments: 58000,
            completedProjectPendingClientCount: 1,
            completedProjectPendingCount: 1,
            totalOutstandingClientAmount: 69000,
            totalOutstandingClientCount: 2,
            taskCompletionRate: 78,
            presentToday: 10,
            pendingLeaveApprovals: 2,
          },
          charts: {
            monthlyFinance: [],
            departmentPerformance: [],
            projectStatus: [],
            taskStatus: [],
            employeeActivity: [],
          },
          upcomingDeadlines: [],
          recentActivities: [],
        }}
      />,
      ['/dashboard']
    );

    expect(screen.getByText('Employees')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Total Projects')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('Monthly Revenue Avg')).toBeInTheDocument();
    expect(screen.getByText('₹52,500.00')).toBeInTheDocument();
    expect(screen.getByText('Total Revenue')).toBeInTheDocument();
    expect(screen.getByText('₹1,00,000.00')).toBeInTheDocument();
    expect(screen.getByText(/After Budgets \(₹80,000\.00\) & Expenses \(₹30,000\.00\)/)).toBeInTheDocument();
    expect(screen.getByText('Total Client Pay')).toBeInTheDocument();
    expect(screen.getByText('₹2,10,000.00')).toBeInTheDocument();
    expect(screen.getByText('Client Pending Payments')).toBeInTheDocument();
    expect(screen.getByText('Completed Project Pending Payments')).toBeInTheDocument();
    expect(screen.getByText('Total Outstanding Client Amount')).toBeInTheDocument();
    expect(screen.getByText('₹58,000.00')).toBeInTheDocument();
    expect(screen.getAllByText('₹69,000.00')).toHaveLength(2);
    expect(screen.queryByText('Outstanding Invoices')).not.toBeInTheDocument();
    expect(screen.queryByText('Task Completion Rate')).not.toBeInTheDocument();
    expect(screen.queryByText('Attendance Today')).not.toBeInTheDocument();
    expect(screen.queryByText('Pending Leave Requests')).not.toBeInTheDocument();
  });

  it('renders OwnerTaskPaymentsPage with assigned tasks, submissions, and payment statuses', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Owner',
      roles: ['SUPER_ADMIN'],
      permissions: ['TASK_MANAGE'],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Owner',
      roles: ['SUPER_ADMIN'],
      permissions: ['TASK_MANAGE'],
    });

    vi.spyOn(employeeService, 'listCompact').mockResolvedValue([
      {
        id: 'emp-a',
        employeeCode: 'KYG-003',
        fullName: 'Employee A',
        email: 'empa@kygon.com',
      },
    ]);
    vi.spyOn(projectService, 'list').mockResolvedValue([]);
    vi.spyOn(taskService, 'ownerPaymentsOverview').mockResolvedValue({
      payableTasksCount: 1,
      totalAssignedValue: 2000,
      pendingReviewCount: 1,
      pendingReviewValue: 2000,
      approvedPayableValue: 0,
      totalPaidValue: 0,
      tasks: [
        {
          id: 't1',
          title: 'Website Homepage Development',
          description: 'Build responsive corporate landing page',
          status: 'UNDER_REVIEW',
          priority: 'HIGH',
          dueDate: '2027-01-31',
          overdue: false,
          taskAmount: 2000,
          paymentStatus: 'SUBMITTED',
          attachmentCount: 1,
          assignees: [{ employeeId: 'emp-a', employeeCode: 'KYG-003', fullName: 'Employee A' }],
          createdAt: '2026-12-20T00:00:00Z',
          updatedAt: '2026-12-21T00:00:00Z',
        },
      ],
      payments: [],
      employeeSummaries: [],
    });

    renderWithProviders(<OwnerTaskPaymentsPage />, ['/task-payments']);

    await waitFor(() => {
      expect(screen.getByText('Owner Task Assignment & Employee Payments')).toBeInTheDocument();
      expect(screen.getByText('Website Homepage Development')).toBeInTheDocument();
      expect(screen.getByText('Employee A')).toBeInTheDocument();
      expect(screen.getAllByText('₹2,000.00').length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: /assign task & amount/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^approve$/i })).toBeInTheDocument();
    });
  });

  it('renders isolated EmployeeDashboardPage with only assigned tasks, deadlines, payment amounts, and approved payments', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'u-emp',
      email: 'empa@kygon.com',
      fullName: 'Employee A',
      roles: ['EMPLOYEE'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'u-emp',
      email: 'empa@kygon.com',
      fullName: 'Employee A',
      roles: ['EMPLOYEE'],
      permissions: [],
    });

    vi.spyOn(taskService, 'list').mockResolvedValue([
      {
        id: 't1',
        title: 'Website Homepage Development',
        description: 'Build responsive landing layout',
        requirements: 'Use Red & White branding',
        status: 'ASSIGNED',
        priority: 'HIGH',
        dueDate: '2027-01-31',
        overdue: false,
        taskAmount: 2000,
        paymentStatus: 'NOT_SUBMITTED',
        attachmentCount: 0,
        assignees: [{ employeeId: 'emp-a', employeeCode: 'KYG-003', fullName: 'Employee A' }],
        createdAt: '2026-12-20T00:00:00Z',
        updatedAt: '2026-12-20T00:00:00Z',
      },
    ]);
    vi.spyOn(taskService, 'myPayments').mockResolvedValue({
      employeeId: 'emp-a',
      employeeCode: 'KYG-003',
      fullName: 'Employee A',
      totalAssignedAmount: 2000,
      totalApprovedPayable: 1500,
      totalPaid: 3000,
      payments: [
        {
          id: 'pay-1',
          taskId: 't-old',
          taskTitle: 'API Auth Integration',
          employeeId: 'emp-a',
          employeeCode: 'KYG-003',
          employeeName: 'Employee A',
          amount: 1500,
          status: 'APPROVED',
          approvedAt: '2026-12-18T10:00:00Z',
          createdAt: '2026-12-18T10:00:00Z',
        },
      ],
    });

    renderWithProviders(<EmployeeDashboardPage />, ['/dashboard']);

    await waitFor(() => {
      expect(screen.getByText('My Assigned Tasks & Payments')).toBeInTheDocument();
      expect(screen.getByText('Website Homepage Development')).toBeInTheDocument();
      expect(screen.getByText('Build responsive landing layout')).toBeInTheDocument();
      expect(screen.getByText('₹2,000.00')).toBeInTheDocument();
      expect(screen.getByText('₹1,500.00')).toBeInTheDocument();
      expect(screen.getByText('₹3,000.00')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /submit completed task/i })).toBeInTheDocument();
      expect(screen.queryByText(/company revenue/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/clients/i)).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /my approved payments/i }));
    await waitFor(() => {
      expect(screen.getByText('API Auth Integration')).toBeInTheDocument();
    });
  });

  it('redirects EMPLOYEE role away from restricted routes like /employees and /task-payments', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'u-emp',
      email: 'empa@kygon.com',
      fullName: 'Employee A',
      roles: ['EMPLOYEE'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'u-emp',
      email: 'empa@kygon.com',
      fullName: 'Employee A',
      roles: ['EMPLOYEE'],
      permissions: [],
    });

    renderWithProviders(
      <Routes>
        <Route path="/dashboard" element={<div>Isolated Employee Workspace</div>} />
        <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER']} />}>
          <Route path="/employees" element={<div>Employee Directory</div>} />
        </Route>
      </Routes>,
      ['/employees']
    );

    await waitFor(() => {
      expect(screen.getByText('Isolated Employee Workspace')).toBeInTheDocument();
      expect(screen.queryByText('Employee Directory')).not.toBeInTheDocument();
    });
  });

  it('supports switching between Fixed Agreed Amount and Monthly Paid billing in Register New Client modal', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['CLIENT_MANAGE'],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['CLIENT_MANAGE'],
    });

    vi.spyOn(employeeService, 'listCompact').mockResolvedValue([]);
    vi.spyOn(clientService, 'list').mockResolvedValue([
      {
        id: 'm-1',
        companyName: 'Kygon Product Client',
        clientName: 'Karthik',
        serviceType: 'SaaS',
        billingType: 'MONTHLY',
        monthlyAmount: 5000,
        amountReceived: 5000,
        remainingBalance: 0,
        totalProjectCost: 1000,
        expectedProfit: 4000,
        realizedCashPosition: 4000,
        email: 'karthik@product.example',
        status: 'ACTIVE',
        contacts: [],
        createdAt: '2026-12-01T00:00:00Z',
      },
    ]);
    const createSpy = vi.spyOn(clientService, 'create').mockResolvedValue({
      id: 'm-2',
      companyName: 'Monthly Retail App',
      clientName: 'Rohan',
      serviceType: 'SaaS',
      billingType: 'MONTHLY',
      monthlyAmount: 7500,
      email: 'rohan@retail.example',
      status: 'ACTIVE',
      contacts: [],
      createdAt: '2026-12-21T00:00:00Z',
    });

    renderWithProviders(<ClientsPage />, ['/clients']);

    await waitFor(() => {
      expect(screen.getByText('Kygon Product Client')).toBeInTheDocument();
      expect(screen.getAllByText('Monthly Paid').length).toBeGreaterThan(0);
      expect(screen.getAllByText('₹5,000.00 / mo').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: /register client/i }));
    await waitFor(() => {
      expect(screen.getByText('Agreed Amount (₹)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^monthly paid$/i }));
    expect(screen.getByText('Monthly Paid Amount (₹/mo)')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('e.g. Rajesh Kumar'), { target: { value: 'Rohan' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. Sri Murugan Textiles'), { target: { value: 'Monthly Retail App' } });
    fireEvent.change(screen.getByPlaceholderText('+91 98765 43210'), { target: { value: '+91 9876500001' } });
    fireEvent.change(screen.getByPlaceholderText('client@example.com'), { target: { value: 'rohan@retail.example' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. Business Owner, Doctor, Builder...'), { target: { value: 'Retailer' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. 5000 (monthly product fee)'), { target: { value: '7500' } });
    fireEvent.change(screen.getByPlaceholderText('Full street address, city, state, pincode'), { target: { value: 'Chennai, TN' } });

    fireEvent.click(screen.getByRole('button', { name: /save client/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          companyName: 'Monthly Retail App',
          billingType: 'MONTHLY',
          monthlyAmount: 7500,
          agreedAmount: undefined,
        })
      );
    });
  });

  it('renders ClientDetailPage monthly plan indicators for Monthly Paid clients', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['CLIENT_MANAGE'],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['CLIENT_MANAGE'],
    });

    vi.spyOn(projectService, 'list').mockResolvedValue([]);
    vi.spyOn(clientService, 'getById').mockResolvedValue({
      id: 'm-1',
      companyName: 'Kygon SaaS Client',
      billingType: 'MONTHLY',
      monthlyAmount: 5000,
      currentMonthReceived: 2000,
      amountReceived: 7000,
      remainingBalance: 3000,
      totalProjectCost: 1200,
      expectedProfit: 5800,
      realizedCashPosition: 5800,
      email: 'saas@kygon.example',
      status: 'ACTIVE',
      contacts: [],
      createdAt: '2026-11-01T00:00:00Z',
    });

    vi.spyOn(clientService, 'getFinancials').mockResolvedValue({
      clientId: 'm-1',
      companyName: 'Kygon SaaS Client',
      billingType: 'MONTHLY',
      monthlyAmount: 5000,
      metrics: {
        billingType: 'MONTHLY',
        monthlyAmount: 5000,
        agreedAmount: 0,
        currentMonthReceived: 2000,
        amountReceived: 7000,
        remainingBalance: 3000,
        totalProjectCost: 1200,
        expectedProfit: 5800,
        realizedCashPosition: 5800,
        paymentCount: 2,
        expenseCount: 1,
      },
      payments: [],
      expenses: [],
    });

    renderWithProviders(
      <Routes>
        <Route path="/clients/:id" element={<ClientDetailPage />} />
      </Routes>,
      ['/clients/m-1']
    );

    await waitFor(() => {
      expect(screen.getByText('Kygon SaaS Client')).toBeInTheDocument();
      expect(screen.getByText('Monthly Paid')).toBeInTheDocument();
      expect(screen.getByText('Monthly Fee')).toBeInTheDocument();
      expect(screen.getAllByText('₹5,000.00 / mo').length).toBeGreaterThan(0);
      expect(screen.getByText('Current Month Collection Progress')).toBeInTheDocument();
    });
  });

  it('toggles password visibility on PasswordInput via show/hide eye button', () => {
    render(<PasswordInput placeholder="Initial password" defaultValue="Kygon@2026" />);
    const input = screen.getByPlaceholderText('Initial password') as HTMLInputElement;
    expect(input.type).toBe('password');

    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(input.type).toBe('text');

    fireEvent.click(screen.getByRole('button', { name: /hide password/i }));
    expect(input.type).toBe('password');
  });

  it('renders official Kygon Groups full logo and collapsed K icon', () => {
    const { rerender } = render(<KygonLogo />);
    const fullImg = screen.getByRole('img', { name: /kygon groups/i }) as HTMLImageElement;
    expect(fullImg.getAttribute('src')).toBe('/kygon-logo.png');

    rerender(<KygonLogo collapsed />);
    const iconImg = screen.getByRole('img', { name: /kygon groups/i }) as HTMLImageElement;
    expect(iconImg.getAttribute('src')).toBe('/kygon-icon.png');
  });

  it('allows Admin to toggle Visible to Manager and Visible to Employee controls on ClientsPage', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['CLIENT_MANAGE'],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['CLIENT_MANAGE'],
    });
    vi.spyOn(employeeService, 'listCompact').mockResolvedValue([]);
    vi.spyOn(clientService, 'list').mockResolvedValue([
      {
        id: 'c-vis',
        companyName: 'Shared Acme Corp',
        clientName: 'Priya Nair',
        serviceType: 'SaaS',
        billingType: 'ONE_TIME',
        agreedAmount: 90000,
        amountReceived: 20000,
        remainingBalance: 70000,
        totalProjectCost: 5000,
        expectedProfit: 85000,
        realizedCashPosition: 15000,
        visibleToManager: false,
        visibleToEmployee: false,
        email: 'priya@sharedacme.example',
        status: 'ACTIVE',
        contacts: [],
        createdAt: '2026-12-20T00:00:00Z',
      },
    ]);
    const visibilitySpy = vi.spyOn(clientService, 'updateVisibility').mockResolvedValue({
      id: 'c-vis',
      companyName: 'Shared Acme Corp',
      email: 'priya@sharedacme.example',
      status: 'ACTIVE',
      visibleToManager: true,
      visibleToEmployee: false,
      contacts: [],
      createdAt: '2026-12-20T00:00:00Z',
    });

    renderWithProviders(<ClientsPage />, ['/clients']);

    await waitFor(() => {
      expect(screen.getByText('Shared Acme Corp')).toBeInTheDocument();
      expect(screen.getByText('Visibility')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^manager$/i }));

    await waitFor(() => {
      expect(visibilitySpy).toHaveBeenCalledWith('c-vis', {
        visibleToManager: true,
        visibleToEmployee: undefined,
      });
    });

    fireEvent.click(screen.getByRole('button', { name: /register client/i }));
    await waitFor(() => {
      expect(screen.getByText('Visible to Manager')).toBeInTheDocument();
      expect(screen.getByText('Visible to Employee')).toBeInTheDocument();
    });
  });

  it('hides all financial and budget details for MANAGER on ClientsPage, ClientDetailPage, and ProjectsPage', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'm1',
      email: 'manager@kygon.com',
      fullName: 'Kygon Manager',
      roles: ['MANAGER'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'm1',
      email: 'manager@kygon.com',
      fullName: 'Kygon Manager',
      roles: ['MANAGER'],
      permissions: [],
    });

    vi.spyOn(clientService, 'list').mockResolvedValue([
      {
        id: 'c-mgr',
        companyName: 'Visible Tech Corp',
        clientName: 'Arjun',
        clientWork: 'Logistics SaaS',
        industry: 'Logistics',
        serviceType: 'SaaS',
        accountManagerName: 'Kygon Manager',
        email: 'arjun@visibletech.example',
        status: 'ACTIVE',
        visibleToManager: true,
        visibleToEmployee: false,
        contacts: [],
        createdAt: '2026-12-20T00:00:00Z',
      },
    ]);
    vi.spyOn(clientService, 'getById').mockResolvedValue({
      id: 'c-mgr',
      companyName: 'Visible Tech Corp',
      clientName: 'Arjun',
      clientWork: 'Logistics SaaS',
      industry: 'Logistics',
      serviceType: 'SaaS',
      email: 'arjun@visibletech.example',
      status: 'ACTIVE',
      visibleToManager: true,
      visibleToEmployee: false,
      contacts: [],
      createdAt: '2026-12-20T00:00:00Z',
    });
    const getFinSpy = vi.spyOn(clientService, 'getFinancials');
    vi.spyOn(departmentService, 'list').mockResolvedValue([]);
    vi.spyOn(employeeService, 'listCompact').mockResolvedValue([]);
    vi.spyOn(projectService, 'list').mockResolvedValue([
      {
        id: 'p-mgr',
        name: 'Visible Dispatch App',
        code: 'PRJ-M1',
        clientId: 'c-mgr',
        status: 'IN_PROGRESS',
        progressPercent: 65,
        archived: false,
        memberCount: 1,
        createdAt: '2026-12-20T00:00:00Z',
      },
    ]);

    const clientsView = renderWithProviders(<ClientsPage />, ['/clients']);
    await waitFor(() => {
      expect(screen.getByText('Visible Tech Corp')).toBeInTheDocument();
      expect(screen.getByText('Logistics SaaS')).toBeInTheDocument();
    });
    expect(screen.queryByText(/agreed amount/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/amount received/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/remaining balance/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/total cost/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/realized cash/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /\+ pay/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /\+ cost/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /register client/i })).not.toBeInTheDocument();
    clientsView.unmount();

    const detailView = renderWithProviders(
      <Routes>
        <Route path="/clients/:id" element={<ClientDetailPage />} />
      </Routes>,
      ['/clients/c-mgr']
    );
    await waitFor(() => {
      expect(screen.getByText('Visible Tech Corp')).toBeInTheDocument();
      expect(screen.getByText('Client Projects')).toBeInTheDocument();
      expect(screen.getByText(/Visible Dispatch App/)).toBeInTheDocument();
    });
    expect(getFinSpy).not.toHaveBeenCalled();
    expect(screen.queryByText(/expected profit/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/payment history/i)).not.toBeInTheDocument();
    detailView.unmount();

    const projectsView = renderWithProviders(<ProjectsPage />, ['/projects']);
    await waitFor(() => {
      expect(screen.getByText('Visible Dispatch App')).toBeInTheDocument();
    });
    expect(screen.queryByText('Budget')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /new project/i }));
    await waitFor(() => {
      expect(screen.getByText('Create Project')).toBeInTheDocument();
    });
    expect(screen.queryByText(/budget/i)).not.toBeInTheDocument();
    projectsView.unmount();
  });

  it('scopes AppShell sidebar navigation items strictly for MANAGER and EMPLOYEE roles', async () => {
    vi.spyOn(notificationService, 'unreadCount').mockResolvedValue(0);

    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'm1',
      email: 'manager@kygon.com',
      fullName: 'Kygon Manager',
      roles: ['MANAGER'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'm1',
      email: 'manager@kygon.com',
      fullName: 'Kygon Manager',
      roles: ['MANAGER'],
      permissions: [],
    });

    const mgrShell = renderWithProviders(
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<div>Manager View</div>} />
        </Route>
      </Routes>,
      ['/dashboard']
    );

    await waitFor(() => {
      expect(screen.getByText('Manager View')).toBeInTheDocument();
    });
    for (const allowed of ['Dashboard', 'Departments', 'Projects', 'Client Interest', 'Tasks', 'Clients', 'Notifications', 'My Profile']) {
      expect(screen.getByText(allowed)).toBeInTheDocument();
    }
    for (const hidden of ['Employees', 'My Product', 'Task Payments', 'CRM & Pipeline', 'Finance', 'HR & Attendance', 'Work Reports', 'Documents', 'Reports & Analytics', 'Audit Logs', 'Admin Settings']) {
      expect(screen.queryByText(hidden)).not.toBeInTheDocument();
    }
    mgrShell.unmount();

    tokenStorage.setStoredUser({
      id: 'e1',
      email: 'employee@kygon.com',
      fullName: 'Kygon Employee',
      roles: ['EMPLOYEE'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'e1',
      email: 'employee@kygon.com',
      fullName: 'Kygon Employee',
      roles: ['EMPLOYEE'],
      permissions: [],
    });

    renderWithProviders(
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<div>Employee View</div>} />
        </Route>
      </Routes>,
      ['/dashboard']
    );

    await waitFor(() => {
      expect(screen.getByText('Employee View')).toBeInTheDocument();
    });
    for (const allowed of ['Dashboard', 'Projects', 'Clients', 'Tasks', 'Notifications', 'My Profile']) {
      expect(screen.getByText(allowed)).toBeInTheDocument();
    }
    for (const hidden of ['Departments', 'Client Interest', 'Employees', 'Finance', 'Admin Settings']) {
      expect(screen.queryByText(hidden)).not.toBeInTheDocument();
    }
  });

  it('renders ManagerDashboardPage with Total Tasks Completed, Total Earned, Paid, and Pending Payout cards', () => {
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
    }

    renderWithProviders(
      <ManagerDashboardPage
        data={{
          role: 'MANAGER',
          metrics: {
            assignedProjects: 3,
            teamMembers: 4,
            pendingTasks: 2,
            completedTasks: 5,
            totalTasksCompleted: 8,
            myAssignedTasks: 4,
            myCompletedTasks: 3,
            overdueTasks: 1,
            teamPresentToday: 3,
            pendingLeaveApprovals: 1,
            pendingWorkReports: 2,
            totalEarned: 12500,
            paidAmount: 9000,
            approvedPayableAmount: 3500,
            myPaymentCount: 3,
          },
          charts: {
            projectProgress: [],
            taskStatus: [],
          },
          upcomingDeadlines: [],
          recentActivities: [],
        }}
      />
    );

    expect(screen.getByText('Total Tasks Completed')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('3 personal · 5 team')).toBeInTheDocument();
    expect(screen.getByText('Total Earned')).toBeInTheDocument();
    expect(screen.getByText('₹12,500.00')).toBeInTheDocument();
    expect(screen.getByText('3 approved task payouts')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.getByText('₹9,000.00')).toBeInTheDocument();
    expect(screen.getByText('Pending Payout')).toBeInTheDocument();
    expect(screen.getByText('₹3,500.00')).toBeInTheDocument();
    expect(screen.getByText('Assigned Projects')).toBeInTheDocument();
    expect(screen.getByText('Team Members')).toBeInTheDocument();
  });

  it('allows Admin on EmployeesPage to view Paid & Pending Payout columns, Add, Edit, and Send payouts', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['USER_MANAGE'],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'a1',
      email: 'admin@kygon.com',
      fullName: 'Kygon Admin',
      roles: ['SUPER_ADMIN'],
      permissions: ['USER_MANAGE'],
    });

    vi.spyOn(departmentService, 'list').mockResolvedValue([]);
    vi.spyOn(departmentService, 'listDesignations').mockResolvedValue([]);
    vi.spyOn(employeeService, 'listCompact').mockResolvedValue([]);
    vi.spyOn(employeeService, 'list').mockResolvedValue({
      content: [
        {
          id: 'emp-2',
          employeeCode: 'KYG-002',
          firstName: 'sangeetha',
          lastName: 'mba',
          fullName: 'sangeetha mba',
          email: 'mba.sangeetha@gmail.com',
          departmentName: 'Caller',
          joiningDate: '2026-12-22',
          employmentStatus: 'ACTIVE',
          employmentType: 'FULL_TIME',
          leaveBalance: 20,
          paidAmount: 1000,
          pendingPayoutAmount: 2500,
          totalEarned: 3500,
          payoutCount: 2,
          createdAt: '2026-12-22T00:00:00Z',
        },
      ],
      page: 0,
      size: 12,
      totalElements: 1,
      totalPages: 1,
      last: true,
    });

    const addSpy = vi.spyOn(employeeService, 'addPayout').mockResolvedValue({
      id: 'p-new',
      title: 'Monthly Bonus',
      amount: 500,
      status: 'PAYMENT_PENDING',
      approvedAt: '2026-12-23T00:00:00Z',
      createdAt: '2026-12-23T00:00:00Z',
    });
    const sendAllSpy = vi.spyOn(employeeService, 'sendAllPendingPayouts').mockResolvedValue({
      employeeId: 'emp-2',
      employeeCode: 'KYG-002',
      fullName: 'sangeetha mba',
      paidAmount: 3500,
      pendingPayoutAmount: 0,
      totalEarned: 3500,
      payoutCount: 2,
      payouts: [],
    });
    vi.spyOn(employeeService, 'getPayouts').mockResolvedValue({
      employeeId: 'emp-2',
      employeeCode: 'KYG-002',
      fullName: 'sangeetha mba',
      paidAmount: 1000,
      pendingPayoutAmount: 2500,
      totalEarned: 3500,
      payoutCount: 1,
      payouts: [
        {
          id: 'p-1',
          title: 'Caller Monthly Work',
          amount: 2500,
          status: 'PAYMENT_PENDING',
          approvedAt: '2026-12-22T00:00:00Z',
          createdAt: '2026-12-22T00:00:00Z',
        },
      ],
    });

    renderWithProviders(<EmployeesPage />, ['/employees']);

    await waitFor(() => {
      expect(screen.getByText('sangeetha mba')).toBeInTheDocument();
      expect(screen.getByText('₹1,000.00')).toBeInTheDocument();
      expect(screen.getByText('Earned: ₹3,500.00')).toBeInTheDocument();
      expect(screen.getByText('₹2,500.00')).toBeInTheDocument();
    });

    // Send pending payout directly from employee directory row
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Send Pending Payout — sangeetha mba/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /confirm send payment/i }));
    await waitFor(() => {
      expect(sendAllSpy).toHaveBeenCalledWith('emp-2', expect.objectContaining({ paymentMethod: 'BANK_TRANSFER' }));
    });

    // Add a new payout from employee directory row
    fireEvent.click(screen.getByRole('button', { name: /\+ pay/i }));
    await waitFor(() => {
      expect(screen.getByText(/Add Payout — sangeetha mba/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. Monthly Work Payout, Bonus, Project Commission'), {
      target: { value: 'Monthly Bonus' },
    });
    fireEvent.change(screen.getByPlaceholderText('2500'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: /save payout/i }));
    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith(
        'emp-2',
        expect.objectContaining({ title: 'Monthly Bonus', amount: 500, status: 'PAYMENT_PENDING' })
      );
    });

    // Open Edit Pay ledger modal
    fireEvent.click(screen.getByRole('button', { name: /edit pay/i }));
    await waitFor(() => {
      expect(screen.getByText(/Manage Payouts — sangeetha mba/i)).toBeInTheDocument();
      expect(screen.getByText('Caller Monthly Work')).toBeInTheDocument();
    });
  });
});

