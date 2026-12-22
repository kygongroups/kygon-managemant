import { apiClient } from './apiClient';
import type {
  ApiResponse,
  ClientInterest,
  ClientInterestListResponse,
  ClientInterestNote,
  ClientInterestStatus,
} from '@/types';

export interface ClientInterestFilters {
  search?: string;
  serviceCategory?: string;
  location?: string;
  status?: string;
  dateAdded?: string;
  followUpDate?: string;
  assignedManagerId?: string;
}

export const clientInterestService = {
  async list(filters?: ClientInterestFilters): Promise<ClientInterestListResponse> {
    const res = await apiClient.get<ApiResponse<ClientInterestListResponse>>('/client-interests', {
      params: filters,
    });
    return res.data.data;
  },

  async create(payload: Record<string, unknown>): Promise<ClientInterest> {
    const res = await apiClient.post<ApiResponse<ClientInterest>>('/client-interests', payload);
    return res.data.data;
  },

  async update(id: string, payload: Record<string, unknown>): Promise<ClientInterest> {
    const res = await apiClient.put<ApiResponse<ClientInterest>>(`/client-interests/${id}`, payload);
    return res.data.data;
  },

  async updateStatus(id: string, status: ClientInterestStatus): Promise<ClientInterest> {
    const res = await apiClient.patch<ApiResponse<ClientInterest>>(
      `/client-interests/${id}/status`,
      null,
      { params: { status } }
    );
    return res.data.data;
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/client-interests/${id}`);
  },

  async listNotes(id: string): Promise<ClientInterestNote[]> {
    const res = await apiClient.get<ApiResponse<ClientInterestNote[]>>(`/client-interests/${id}/notes`);
    return res.data.data;
  },

  async addNote(
    id: string,
    payload: { note: string; followUpDate?: string }
  ): Promise<ClientInterestNote> {
    const res = await apiClient.post<ApiResponse<ClientInterestNote>>(
      `/client-interests/${id}/notes`,
      payload
    );
    return res.data.data;
  },
};
