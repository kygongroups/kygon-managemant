import { apiClient } from './apiClient';
import type { ApiResponse, NotificationItem, PageResponse } from '@/types';

export const notificationService = {
  async list(page = 0, size = 20): Promise<PageResponse<NotificationItem>> {
    const res = await apiClient.get<ApiResponse<PageResponse<NotificationItem>>>('/notifications', {
      params: { page, size },
    });
    return res.data.data;
  },

  async unreadCount(): Promise<number> {
    const res = await apiClient.get<ApiResponse<{ count: number }>>('/notifications/unread-count');
    return res.data.data.count;
  },

  async markRead(id: string): Promise<NotificationItem> {
    const res = await apiClient.patch<ApiResponse<NotificationItem>>(`/notifications/${id}/read`);
    return res.data.data;
  },

  async markAllRead(): Promise<number> {
    const res = await apiClient.patch<ApiResponse<{ updated: number }>>('/notifications/read-all');
    return res.data.data.updated;
  },

  async sendAnnouncement(payload: { title: string; message: string; targetRole?: string; link?: string }) {
    const res = await apiClient.post<ApiResponse<{ sentCount: number }>>('/notifications/announcements', payload);
    return res.data.data;
  },
};

