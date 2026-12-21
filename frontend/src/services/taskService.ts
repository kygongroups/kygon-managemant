import { apiClient } from './apiClient';
import type {
  ApiResponse,
  EmployeeMyPayments,
  OwnerTaskPaymentsOverview,
  Task,
  TaskDetail,
} from '@/types';

export const taskService = {
  async list(params?: {
    projectId?: string;
    status?: string;
    priority?: string;
    paymentStatus?: string;
    assigneeId?: string;
    overdueOnly?: boolean;
    search?: string;
  }): Promise<Task[]> {
    const res = await apiClient.get<ApiResponse<Task[]>>('/tasks', { params });
    return res.data.data;
  },

  async ownerPaymentsOverview(): Promise<OwnerTaskPaymentsOverview> {
    const res = await apiClient.get<ApiResponse<OwnerTaskPaymentsOverview>>('/tasks/owner/payments');
    return res.data.data;
  },

  async myPayments(): Promise<EmployeeMyPayments> {
    const res = await apiClient.get<ApiResponse<EmployeeMyPayments>>('/tasks/my-payments');
    return res.data.data;
  },

  async getById(id: string): Promise<TaskDetail> {
    const res = await apiClient.get<ApiResponse<TaskDetail>>(`/tasks/${id}`);
    return res.data.data;
  },

  async create(payload: Record<string, unknown>): Promise<Task> {
    const res = await apiClient.post<ApiResponse<Task>>('/tasks', payload);
    return res.data.data;
  },

  async update(id: string, payload: Record<string, unknown>): Promise<Task> {
    const res = await apiClient.put<ApiResponse<Task>>(`/tasks/${id}`, payload);
    return res.data.data;
  },

  async updateStatus(id: string, status: string): Promise<Task> {
    const res = await apiClient.patch<ApiResponse<Task>>(`/tasks/${id}/status`, null, {
      params: { status },
    });
    return res.data.data;
  },

  async submitWork(id: string, payload: { submissionNotes?: string }): Promise<Task> {
    const res = await apiClient.post<ApiResponse<Task>>(`/tasks/${id}/submit`, payload);
    return res.data.data;
  },

  async reviewSubmission(
    id: string,
    payload: { action: 'UNDER_REVIEW' | 'APPROVE' | 'REVISION_REQUIRED'; reviewComment?: string }
  ): Promise<Task> {
    const res = await apiClient.post<ApiResponse<Task>>(`/tasks/${id}/review`, payload);
    return res.data.data;
  },

  async updatePaymentStatus(
    id: string,
    payload: {
      status: 'PAYMENT_PENDING' | 'PAID';
      paymentMethod?: string;
      paymentReference?: string;
      notes?: string;
    }
  ): Promise<Task> {
    const res = await apiClient.patch<ApiResponse<Task>>(`/tasks/${id}/payment-status`, payload);
    return res.data.data;
  },

  async addComment(id: string, content: string) {
    const res = await apiClient.post(`/tasks/${id}/comments`, { content });
    return res.data.data;
  },

  async uploadAttachment(taskId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post(`/tasks/${taskId}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async downloadAttachment(taskId: string, attachmentId: string): Promise<Blob> {
    const res = await apiClient.get(`/tasks/${taskId}/attachments/${attachmentId}/download`, {
      responseType: 'blob',
    });
    return res.data;
  },
};
