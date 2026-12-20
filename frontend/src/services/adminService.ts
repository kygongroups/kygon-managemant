import { apiClient } from './apiClient';
import type { ApiResponse, AuditLogItem, Company, PageResponse, Permission, RoleDto, UserAccount } from '@/types';

export const adminService = {
  async getCompany(): Promise<Company> {
    const res = await apiClient.get<ApiResponse<Company>>('/company');
    return res.data.data;
  },

  async updateCompany(payload: Partial<Company>): Promise<Company> {
    const res = await apiClient.put<ApiResponse<Company>>('/company', payload);
    return res.data.data;
  },

  async uploadCompanyLogo(file: File): Promise<Company> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<ApiResponse<Company>>('/company/logo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async listUsers(page = 0, size = 20): Promise<PageResponse<UserAccount>> {
    const res = await apiClient.get<ApiResponse<PageResponse<UserAccount>>>('/users', {
      params: { page, size },
    });
    return res.data.data;
  },

  async createUser(payload: {
    email: string;
    fullName: string;
    phone?: string;
    password: string;
    roles: string[];
  }): Promise<UserAccount> {
    const res = await apiClient.post<ApiResponse<UserAccount>>('/users', payload);
    return res.data.data;
  },

  async updateUserRoles(id: string, roles: string[]): Promise<UserAccount> {
    const res = await apiClient.put<ApiResponse<UserAccount>>(`/users/${id}/roles`, { roles });
    return res.data.data;
  },

  async toggleUserStatus(id: string, active: boolean): Promise<UserAccount> {
    const res = await apiClient.patch<ApiResponse<UserAccount>>(`/users/${id}/status`, null, {
      params: { active },
    });
    return res.data.data;
  },

  async listRoles(): Promise<RoleDto[]> {
    const res = await apiClient.get<ApiResponse<RoleDto[]>>('/users/roles');
    return res.data.data;
  },

  async listPermissions(): Promise<Permission[]> {
    const res = await apiClient.get<ApiResponse<Permission[]>>('/users/permissions');
    return res.data.data;
  },

  async updateRolePermissions(roleId: string, permissions: string[]): Promise<RoleDto> {
    const res = await apiClient.put<ApiResponse<RoleDto>>(`/users/roles/${roleId}/permissions`, { permissions });
    return res.data.data;
  },

  async listAuditLogs(params?: { entityType?: string; page?: number; size?: number }): Promise<PageResponse<AuditLogItem>> {
    const res = await apiClient.get<ApiResponse<PageResponse<AuditLogItem>>>('/audit-logs', { params });
    return res.data.data;
  },
};

