import { apiClient } from './apiClient';
import type { ApiResponse, DailyWorkReport } from '@/types';

export const workReportService = {
  async list(params?: {
    employeeId?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<DailyWorkReport[]> {
    const res = await apiClient.get<ApiResponse<DailyWorkReport[]>>('/work-reports', { params });
    return res.data.data;
  },

  async submit(payload: Record<string, unknown>): Promise<DailyWorkReport> {
    const res = await apiClient.post<ApiResponse<DailyWorkReport>>('/work-reports', payload);
    return res.data.data;
  },

  async review(id: string, status: 'APPROVED' | 'MODIFICATIONS_REQUESTED', comment?: string): Promise<DailyWorkReport> {
    const res = await apiClient.patch<ApiResponse<DailyWorkReport>>(`/work-reports/${id}/review`, {
      status,
      comment,
    });
    return res.data.data;
  },

  async addComment(id: string, content: string) {
    const res = await apiClient.post(`/work-reports/${id}/comments`, { content });
    return res.data.data;
  },
};

