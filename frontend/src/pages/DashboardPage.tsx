import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { dashboardService } from '@/services/dashboardService';
import { ErrorState, LoadingState } from '@/components/ui';
import { getErrorMessage } from '@/utils/format';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { ManagerDashboardPage } from '@/pages/manager/ManagerDashboardPage';
import { EmployeeDashboardPage } from '@/pages/employee/EmployeeDashboardPage';
import { ClientDashboardPage } from '@/pages/client/ClientDashboardPage';

export const DashboardPage: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: dashboardService.getDashboard,
  });

  if (isLoading) return <LoadingState label="Loading live dashboard metrics..." />;
  if (error || !data) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;

  switch (data.role) {
    case 'SUPER_ADMIN':
      return <AdminDashboardPage data={data} />;
    case 'MANAGER':
      return <ManagerDashboardPage data={data} />;
    case 'EMPLOYEE':
      return <EmployeeDashboardPage data={data} />;
    case 'CLIENT':
      return <ClientDashboardPage data={data} />;
    default:
      return <ErrorState message="Unsupported role workspace" />;
  }
};

