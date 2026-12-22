import { apiClient } from './apiClient';
import type { ApiResponse, Client, ClientContact, ClientFinancialDetail, Expense, Payment } from '@/types';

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

  async getFinancials(id: string): Promise<ClientFinancialDetail> {
    const res = await apiClient.get<ApiResponse<ClientFinancialDetail>>(`/clients/${id}/financials`);
    return res.data.data;
  },

  async recordPayment(
    clientId: string,
    payload: {
      amount: number;
      paymentDate?: string;
      paymentMethod?: string;
      referenceNumber?: string;
      invoiceId?: string;
      notes?: string;
    }
  ): Promise<Payment> {
    const res = await apiClient.post<ApiResponse<Payment>>(`/clients/${clientId}/payments`, payload);
    return res.data.data;
  },

  async deletePayment(clientId: string, paymentId: string): Promise<void> {
    await apiClient.delete(`/clients/${clientId}/payments/${paymentId}`);
  },

  async recordExpense(
    clientId: string,
    payload: {
      title: string;
      category: string;
      amount: number;
      expenseDate?: string;
      projectId?: string;
      vendor?: string;
      notes?: string;
    }
  ): Promise<Expense> {
    const res = await apiClient.post<ApiResponse<Expense>>(`/clients/${clientId}/expenses`, payload);
    return res.data.data;
  },

  async deleteExpense(clientId: string, expenseId: string): Promise<void> {
    await apiClient.delete(`/clients/${clientId}/expenses/${expenseId}`);
  },

  async create(payload: Record<string, unknown>): Promise<Client> {
    const res = await apiClient.post<ApiResponse<Client>>('/clients', payload);
    return res.data.data;
  },

  async update(id: string, payload: Record<string, unknown>): Promise<Client> {
    const res = await apiClient.put<ApiResponse<Client>>(`/clients/${id}`, payload);
    return res.data.data;
  },

  async updateVisibility(
    id: string,
    payload: { visibleToManager?: boolean; visibleToEmployee?: boolean }
  ): Promise<Client> {
    const res = await apiClient.patch<ApiResponse<Client>>(`/clients/${id}/visibility`, payload);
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

