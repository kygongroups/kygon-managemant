import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/pages/auth/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { EmployeesPage } from '@/modules/employees/EmployeesPage';
import { EmployeeDetailPage } from '@/modules/employees/EmployeeDetailPage';
import { DepartmentsPage } from '@/modules/departments/DepartmentsPage';
import { ProjectsPage } from '@/modules/projects/ProjectsPage';
import { MyProjectsPage } from '@/modules/projects/MyProjectsPage';
import { ProjectDetailPage } from '@/modules/projects/ProjectDetailPage';
import { ClientInterestPage } from '@/modules/clients/ClientInterestPage';
import { TasksPage } from '@/modules/tasks/TasksPage';
import { OwnerTaskPaymentsPage } from '@/modules/tasks/OwnerTaskPaymentsPage';
import { ClientsPage } from '@/modules/clients/ClientsPage';
import { ClientDetailPage } from '@/modules/clients/ClientDetailPage';
import { CrmPage } from '@/modules/crm/CrmPage';
import { FinancePage } from '@/modules/finance/FinancePage';
import { HrAttendancePage } from '@/modules/hr/HrAttendancePage';
import { WorkReportsPage } from '@/modules/reports/WorkReportsPage';
import { DocumentsPage } from '@/modules/documents/DocumentsPage';
import { AnalyticsReportsPage } from '@/modules/reports/AnalyticsReportsPage';
import { NotificationsPage } from '@/modules/notifications/NotificationsPage';
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage';
import { AuditLogsPage } from '@/pages/admin/AuditLogsPage';
import { ProfilePage } from '@/pages/employee/ProfilePage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />

                <Route element={<ProtectedRoute />}>
                  <Route element={<AppShell />}>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/profile" element={<ProfilePage />} />

                    <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'EMPLOYEE']} />}>
                      <Route path="/tasks" element={<TasksPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER']} />}>
                      <Route path="/departments" element={<DepartmentsPage />} />
                      <Route path="/client-interest" element={<ClientInterestPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'EMPLOYEE', 'CLIENT']} />}>
                      <Route path="/projects" element={<ProjectsPage />} />
                      <Route path="/projects/:id" element={<ProjectDetailPage />} />
                      <Route path="/clients" element={<ClientsPage />} />
                      <Route path="/clients/:id" element={<ClientDetailPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN', 'CLIENT']} />}>
                      <Route path="/my-project" element={<MyProjectsPage />} />
                      <Route path="/documents" element={<DocumentsPage />} />
                      <Route path="/finance" element={<FinancePage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />}>
                      <Route path="/employees" element={<EmployeesPage />} />
                      <Route path="/employees/:id" element={<EmployeeDetailPage />} />
                      <Route path="/hr" element={<HrAttendancePage />} />
                      <Route path="/work-reports" element={<WorkReportsPage />} />
                      <Route path="/crm" element={<CrmPage />} />
                      <Route path="/reports" element={<AnalyticsReportsPage />} />
                      <Route path="/task-payments" element={<OwnerTaskPaymentsPage />} />
                      <Route path="/settings" element={<AdminSettingsPage />} />
                      <Route path="/audit-logs" element={<AuditLogsPage />} />
                    </Route>
                  </Route>
                </Route>

                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;

