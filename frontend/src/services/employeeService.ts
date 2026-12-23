import { apiClient } from './apiClient';
import type {
  ApiResponse,
  Employee,
  EmployeeDocument,
  EmployeePayoutItem,
  EmployeePayoutOverview,
  EmployeeSummary,
  PageResponse,
} from '@/types';

export const employeeService = {
  async list(params?: {
    search?: string;
    departmentId?: string;
    status?: string;
    page?: number;
    size?: number;
    sortBy?: string;
    sortDir?: string;
  }): Promise<PageResponse<Employee>> {
    const res = await apiClient.get<ApiResponse<PageResponse<Employee>>>('/employees', { params });
    return res.data.data;
  },

  async listCompact(): Promise<EmployeeSummary[]> {
    const res = await apiClient.get<ApiResponse<EmployeeSummary[]>>('/employees/all');
    return res.data.data;
  },

  async me(): Promise<Employee> {
    const res = await apiClient.get<ApiResponse<Employee>>('/employees/me');
    return res.data.data;
  },

  async getById(id: string): Promise<Employee> {
    const res = await apiClient.get<ApiResponse<Employee>>(`/employees/${id}`);
    return res.data.data;
  },

  async create(payload: Record<string, unknown>): Promise<Employee> {
    const res = await apiClient.post<ApiResponse<Employee>>('/employees', payload);
    return res.data.data;
  },

  async update(id: string, payload: Record<string, unknown>): Promise<Employee> {
    const res = await apiClient.put<ApiResponse<Employee>>(`/employees/${id}`, payload);
    return res.data.data;
  },

  async updateStatus(id: string, status: string): Promise<Employee> {
    const res = await apiClient.patch<ApiResponse<Employee>>(`/employees/${id}/status`, null, {
      params: { status },
    });
    return res.data.data;
  },

  async listDocuments(employeeId: string): Promise<EmployeeDocument[]> {
    const res = await apiClient.get<ApiResponse<EmployeeDocument[]>>(`/employees/${employeeId}/documents`);
    return res.data.data;
  },

  async uploadDocument(employeeId: string, title: string, file: File): Promise<EmployeeDocument> {
    const formData = new FormData();
    formData.append('title', title);
    formData.append('file', file);
    const res = await apiClient.post<ApiResponse<EmployeeDocument>>(`/employees/${employeeId}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async downloadDocument(employeeId: string, docId: string): Promise<Blob> {
    const res = await apiClient.get(`/employees/${employeeId}/documents/${docId}/download`, {
      responseType: 'blob',
    });
    return res.data;
  },

  async uploadPhoto(employeeId: string, file: File): Promise<Employee> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<ApiResponse<Employee>>(`/employees/${employeeId}/photo`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async getPayouts(employeeId: string): Promise<EmployeePayoutOverview> {
    const res = await apiClient.get<ApiResponse<EmployeePayoutOverview>>(`/employees/${employeeId}/payouts`);
    return res.data.data;
  },

  async addPayout(
    employeeId: string,
    payload: {
      title: string;
      amount: number;
      status?: string;
      paymentMethod?: string;
      paymentReference?: string;
      notes?: string;
    }
  ): Promise<EmployeePayoutItem> {
    const res = await apiClient.post<ApiResponse<EmployeePayoutItem>>(`/employees/${employeeId}/payouts`, payload);
    return res.data.data;
  },

  async updatePayout(
    employeeId: string,
    payoutId: string,
    payload: {
      title: string;
      amount: number;
      status?: string;
      paymentMethod?: string;
      paymentReference?: string;
      notes?: string;
    }
  ): Promise<EmployeePayoutItem> {
    const res = await apiClient.put<ApiResponse<EmployeePayoutItem>>(
      `/employees/${employeeId}/payouts/${payoutId}`,
      payload
    );
    return res.data.data;
  },

  async sendPayout(
    employeeId: string,
    payoutId: string,
    payload?: { paymentMethod?: string; paymentReference?: string; notes?: string }
  ): Promise<EmployeePayoutItem> {
    const res = await apiClient.patch<ApiResponse<EmployeePayoutItem>>(
      `/employees/${employeeId}/payouts/${payoutId}/send`,
      payload || {}
    );
    return res.data.data;
  },

  async sendAllPendingPayouts(
    employeeId: string,
    payload?: { paymentMethod?: string; paymentReference?: string; notes?: string }
  ): Promise<EmployeePayoutOverview> {
    const res = await apiClient.post<ApiResponse<EmployeePayoutOverview>>(
      `/employees/${employeeId}/payouts/send-pending`,
      payload || {}
    );
    return res.data.data;
  },

  async deletePayout(employeeId: string, payoutId: string): Promise<void> {
    await apiClient.delete(`/employees/${employeeId}/payouts/${payoutId}`);
  },
};

