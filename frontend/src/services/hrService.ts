import { apiClient } from './apiClient';
import type {
  ApiResponse,
  AttendanceRecord,
  AttendanceSummary,
  Holiday,
  LeaveRequest,
  TodayAttendanceStatus,
} from '@/types';

export const hrService = {
  async checkIn(notes?: string): Promise<AttendanceRecord> {
    const res = await apiClient.post<ApiResponse<AttendanceRecord>>('/attendance/check-in', { notes });
    return res.data.data;
  },

  async checkOut(notes?: string): Promise<AttendanceRecord> {
    const res = await apiClient.post<ApiResponse<AttendanceRecord>>('/attendance/check-out', { notes });
    return res.data.data;
  },

  async todayAttendance(): Promise<TodayAttendanceStatus> {
    const res = await apiClient.get<ApiResponse<TodayAttendanceStatus>>('/attendance/today');
    return res.data.data;
  },

  async listAttendance(params?: {
    employeeId?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<AttendanceRecord[]> {
    const res = await apiClient.get<ApiResponse<AttendanceRecord[]>>('/attendance', { params });
    return res.data.data;
  },

  async attendanceSummary(params?: { year?: number; month?: number; employeeId?: string }): Promise<AttendanceSummary> {
    const res = await apiClient.get<ApiResponse<AttendanceSummary>>('/attendance/summary', { params });
    return res.data.data;
  },

  async listLeaves(status?: string): Promise<LeaveRequest[]> {
    const res = await apiClient.get<ApiResponse<LeaveRequest[]>>('/hr/leaves', {
      params: status ? { status } : undefined,
    });
    return res.data.data;
  },

  async applyLeave(payload: {
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string;
  }): Promise<LeaveRequest> {
    const res = await apiClient.post<ApiResponse<LeaveRequest>>('/hr/leaves', payload);
    return res.data.data;
  },

  async approveLeave(id: string, comment?: string): Promise<LeaveRequest> {
    const res = await apiClient.patch<ApiResponse<LeaveRequest>>(`/hr/leaves/${id}/approve`, { comment });
    return res.data.data;
  },

  async rejectLeave(id: string, comment?: string): Promise<LeaveRequest> {
    const res = await apiClient.patch<ApiResponse<LeaveRequest>>(`/hr/leaves/${id}/reject`, { comment });
    return res.data.data;
  },

  async listHolidays(): Promise<Holiday[]> {
    const res = await apiClient.get<ApiResponse<Holiday[]>>('/hr/holidays');
    return res.data.data;
  },

  async createHoliday(payload: { name: string; holidayDate: string; description?: string }): Promise<Holiday> {
    const res = await apiClient.post<ApiResponse<Holiday>>('/hr/holidays', payload);
    return res.data.data;
  },

  async deleteHoliday(id: string): Promise<void> {
    await apiClient.delete(`/hr/holidays/${id}`);
  },
};

