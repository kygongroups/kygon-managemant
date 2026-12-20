import { apiClient } from './apiClient';
import type { ApiResponse, Client, Lead, LeadActivity, Proposal } from '@/types';

export const crmService = {
  async listLeads(stage?: string): Promise<Lead[]> {
    const res = await apiClient.get<ApiResponse<Lead[]>>('/crm/leads', {
      params: stage ? { stage } : undefined,
    });
    return res.data.data;
  },

  async createLead(payload: Record<string, unknown>): Promise<Lead> {
    const res = await apiClient.post<ApiResponse<Lead>>('/crm/leads', payload);
    return res.data.data;
  },

  async updateLead(id: string, payload: Record<string, unknown>): Promise<Lead> {
    const res = await apiClient.put<ApiResponse<Lead>>(`/crm/leads/${id}`, payload);
    return res.data.data;
  },

  async updateStage(id: string, stage: string): Promise<Lead> {
    const res = await apiClient.patch<ApiResponse<Lead>>(`/crm/leads/${id}/stage`, null, {
      params: { stage },
    });
    return res.data.data;
  },

  async convertLead(id: string): Promise<Client> {
    const res = await apiClient.post<ApiResponse<Client>>(`/crm/leads/${id}/convert`);
    return res.data.data;
  },

  async deleteLead(id: string): Promise<void> {
    await apiClient.delete(`/crm/leads/${id}`);
  },

  async listActivities(leadId: string): Promise<LeadActivity[]> {
    const res = await apiClient.get<ApiResponse<LeadActivity[]>>(`/crm/leads/${leadId}/activities`);
    return res.data.data;
  },

  async addActivity(leadId: string, payload: { activityType: string; summary: string }): Promise<LeadActivity> {
    const res = await apiClient.post<ApiResponse<LeadActivity>>(`/crm/leads/${leadId}/activities`, payload);
    return res.data.data;
  },

  async listProposals(): Promise<Proposal[]> {
    const res = await apiClient.get<ApiResponse<Proposal[]>>('/crm/proposals');
    return res.data.data;
  },

  async createProposal(payload: Record<string, unknown>): Promise<Proposal> {
    const res = await apiClient.post<ApiResponse<Proposal>>('/crm/proposals', payload);
    return res.data.data;
  },

  async updateProposalStatus(id: string, status: string): Promise<Proposal> {
    const res = await apiClient.patch<ApiResponse<Proposal>>(`/crm/proposals/${id}/status`, null, {
      params: { status },
    });
    return res.data.data;
  },
};

