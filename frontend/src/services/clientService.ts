import { apiClient } from './apiClient';
import type { ApiResponse, Client, ClientContact } from '@/types';

export const clientService = {
  async list(search?: string): Promise<Client[]> {
    const res = await apiClient.get<ApiResponse<Client[]>>('/clients', {
      params: search ? { search } : undefined,
    });
    return res.data.data;
  },

  async me(): Promise<Client> {
    const res = await apiClient.get<ApiResponse<Client>>('/clients/me');
    return res.data.data;
  },

  async getById(id: string): Promise<Client> {
    const res = await apiClient.get<ApiResponse<Client>>(`/clients/${id}`);
    return res.data.data;
  },

  async create(payload: Record<string, unknown>): Promise<Client> {
    const res = await apiClient.post<ApiResponse<Client>>('/clients', payload);
    return res.data.data;
  },

  async update(id: string, payload: Record<string, unknown>): Promise<Client> {
    const res = await apiClient.put<ApiResponse<Client>>(`/clients/${id}`, payload);
    return res.data.data;
  },

  async addContact(
    clientId: string,
    payload: { name: string; role?: string; email?: string; phone?: string; primary?: boolean }
  ): Promise<ClientContact> {
    const res = await apiClient.post<ApiResponse<ClientContact>>(`/clients/${clientId}/contacts`, payload);
    return res.data.data;
  },

  async archive(id: string): Promise<void> {
    await apiClient.delete(`/clients/${id}`);
  },
};

