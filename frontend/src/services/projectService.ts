import { apiClient } from './apiClient';
import type { ApiResponse, Milestone, Project, ProjectDetail } from '@/types';

export const projectService = {
  async list(params?: { search?: string; status?: string; archived?: boolean }): Promise<Project[]> {
    const res = await apiClient.get<ApiResponse<Project[]>>('/projects', { params });
    return res.data.data;
  },

  async getById(id: string): Promise<ProjectDetail> {
    const res = await apiClient.get<ApiResponse<ProjectDetail>>(`/projects/${id}`);
    return res.data.data;
  },

  async create(payload: Record<string, unknown>): Promise<Project> {
    const res = await apiClient.post<ApiResponse<Project>>('/projects', payload);
    return res.data.data;
  },

  async update(id: string, payload: Record<string, unknown>): Promise<Project> {
    const res = await apiClient.put<ApiResponse<Project>>(`/projects/${id}`, payload);
    return res.data.data;
  },

  async setArchived(id: string, archived: boolean): Promise<Project> {
    const res = await apiClient.patch<ApiResponse<Project>>(`/projects/${id}/archive`, null, {
      params: { archived },
    });
    return res.data.data;
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/projects/${id}`);
  },

  async addMember(projectId: string, employeeId: string, projectRole = 'MEMBER'): Promise<void> {
    await apiClient.post(`/projects/${projectId}/members`, { employeeId, projectRole });
  },

  async removeMember(projectId: string, employeeId: string): Promise<void> {
    await apiClient.delete(`/projects/${projectId}/members/${employeeId}`);
  },

  async createMilestone(
    projectId: string,
    payload: { title: string; description?: string; dueDate?: string; status?: string }
  ): Promise<Milestone> {
    const res = await apiClient.post<ApiResponse<Milestone>>(`/projects/${projectId}/milestones`, payload);
    return res.data.data;
  },

  async updateMilestoneStatus(projectId: string, milestoneId: string, status: string): Promise<Milestone> {
    const res = await apiClient.patch<ApiResponse<Milestone>>(
      `/projects/${projectId}/milestones/${milestoneId}`,
      null,
      { params: { status } }
    );
    return res.data.data;
  },

  async addComment(projectId: string, content: string) {
    const res = await apiClient.post(`/projects/${projectId}/comments`, { content });
    return res.data.data;
  },
};

