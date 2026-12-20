import { apiClient } from './apiClient';
import type { ApiResponse, DocumentItem, DocumentVersion } from '@/types';

export const documentService = {
  async list(params?: { category?: string; archived?: boolean; search?: string }): Promise<DocumentItem[]> {
    const res = await apiClient.get<ApiResponse<DocumentItem[]>>('/documents', { params });
    return res.data.data;
  },

  async upload(payload: {
    title: string;
    category: string;
    entityType?: string;
    entityId?: string;
    accessScope: string;
    file: File;
  }): Promise<DocumentItem> {
    const formData = new FormData();
    formData.append('title', payload.title);
    formData.append('category', payload.category);
    if (payload.entityType) formData.append('entityType', payload.entityType);
    if (payload.entityId) formData.append('entityId', payload.entityId);
    formData.append('accessScope', payload.accessScope);
    formData.append('file', payload.file);
    const res = await apiClient.post<ApiResponse<DocumentItem>>('/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async uploadVersion(id: string, file: File): Promise<DocumentItem> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<ApiResponse<DocumentItem>>(`/documents/${id}/versions`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async versions(id: string): Promise<DocumentVersion[]> {
    const res = await apiClient.get<ApiResponse<DocumentVersion[]>>(`/documents/${id}/versions`);
    return res.data.data;
  },

  async archive(id: string, archived: boolean): Promise<DocumentItem> {
    const res = await apiClient.patch<ApiResponse<DocumentItem>>(`/documents/${id}/archive`, null, {
      params: { archived },
    });
    return res.data.data;
  },

  async download(id: string, version?: number): Promise<Blob> {
    const res = await apiClient.get(`/documents/${id}/download`, {
      params: version ? { version } : undefined,
      responseType: 'blob',
    });
    return res.data;
  },
};

