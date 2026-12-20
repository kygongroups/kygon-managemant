import { apiClient, tokenStorage } from './apiClient';
import type { ApiResponse, AuthResponse, UserDto } from '@/types';

export const authService = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const res = await apiClient.post<ApiResponse<AuthResponse>>('/auth/login', { email, password });
    const data = res.data.data;
    tokenStorage.setTokens(data.accessToken, data.refreshToken);
    tokenStorage.setStoredUser(data.user);
    return data;
  },

  async logout(): Promise<void> {
    const refreshToken = tokenStorage.getRefreshToken();
    try {
      await apiClient.post('/auth/logout', { refreshToken });
    } catch {
      // Ignore logout network failures
    } finally {
      tokenStorage.clear();
    }
  },

  async me(): Promise<UserDto> {
    const res = await apiClient.get<ApiResponse<UserDto>>('/auth/me');
    tokenStorage.setStoredUser(res.data.data);
    return res.data.data;
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await apiClient.post('/auth/change-password', { currentPassword, newPassword });
  },
};

