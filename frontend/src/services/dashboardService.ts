import { apiClient } from './apiClient';
import type { ApiResponse } from '@/types';

export const dashboardService = {
  async getDashboard(): Promise<Record<string, any>> {
    const res = await apiClient.get<ApiResponse<Record<string, any>>>('/analytics/dashboard');
    return res.data.data;
  },

  async getReports(params?: {
    fromDate?: string;
    toDate?: string;
    departmentId?: string;
    projectId?: string;
  }): Promise<Record<string, any>> {
    const res = await apiClient.get<ApiResponse<Record<string, any>>>('/analytics/reports', { params });
    return res.data.data;
  },

  async exportCsv(type: string): Promise<Blob> {
    const res = await apiClient.get('/analytics/reports/export', {
      params: { type },
      responseType: 'blob',
    });
    return res.data;
  },
};

