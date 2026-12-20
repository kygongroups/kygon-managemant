import { apiClient } from './apiClient';
import type { ApiResponse, Task, TaskDetail } from '@/types';

export const taskService = {
  async list(params?: {
    projectId?: string;
    status?: string;
    priority?: string;
    assigneeId?: string;
    overdueOnly?: boolean;
    search?: string;
  }): Promise<Task[]> {
    const res = await apiClient.get<ApiResponse<Task[]>>('/tasks', { params });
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

