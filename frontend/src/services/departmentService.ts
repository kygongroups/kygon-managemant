import { apiClient } from './apiClient';
import type { ApiResponse, Department, DepartmentDetail, Designation } from '@/types';

export const departmentService = {
  async list(): Promise<Department[]> {
    const res = await apiClient.get<ApiResponse<Department[]>>('/departments');
    return res.data.data;
  },

  async getById(id: string): Promise<DepartmentDetail> {
    const res = await apiClient.get<ApiResponse<DepartmentDetail>>(`/departments/${id}`);
    return res.data.data;
  },

  async create(payload: {
    name: string;
    code: string;
    description?: string;
    headEmployeeId?: string;
    active?: boolean;
  }): Promise<Department> {
    const res = await apiClient.post<ApiResponse<Department>>('/departments', payload);
    return res.data.data;
  },

  async update(
    id: string,
    payload: { name: string; code: string; description?: string; headEmployeeId?: string; active?: boolean }
  ): Promise<Department> {
    const res = await apiClient.put<ApiResponse<Department>>(`/departments/${id}`, payload);
    return res.data.data;
  },

  async assignMember(departmentId: string, employeeId: string): Promise<void> {
    await apiClient.post(`/departments/${departmentId}/members/${employeeId}`);
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/departments/${id}`);
  },

  async listDesignations(): Promise<Designation[]> {
    const res = await apiClient.get<ApiResponse<Designation[]>>('/designations');
    return res.data.data;
  },

  async createDesignation(payload: { title: string; level?: string; description?: string }): Promise<Designation> {
    const res = await apiClient.post<ApiResponse<Designation>>('/designations', payload);
    return res.data.data;
  },

  async deleteDesignation(id: string): Promise<void> {
    await apiClient.delete(`/designations/${id}`);
  },
};

