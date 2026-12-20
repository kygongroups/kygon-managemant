import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '@/services/authService';
import { tokenStorage } from '@/services/apiClient';
import type { RoleName, UserDto } from '@/types';

interface AuthContextValue {
  user: UserDto | null;
  loading: boolean;
  isAuthenticated: boolean;
  primaryRole: RoleName | null;
  hasRole: (...roles: RoleName[]) => boolean;
  hasPermission: (code: string) => boolean;
  login: (email: string, password: string) => Promise<UserDto>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserDto | null>(() => tokenStorage.getStoredUser());
  const [loading, setLoading] = useState<boolean>(Boolean(tokenStorage.getAccessToken()));

  const refreshProfile = useCallback(async () => {
    if (!tokenStorage.getAccessToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const profile = await authService.me();
      setUser(profile);
    } catch {
      tokenStorage.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
    const handleExpired = () => {
      setUser(null);
      setLoading(false);
    };
    window.addEventListener('kygon:auth-expired', handleExpired);
    return () => window.removeEventListener('kygon:auth-expired', handleExpired);
  }, [refreshProfile]);

  const login = async (email: string, password: string): Promise<UserDto> => {
    const res = await authService.login(email, password);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
  };

  const hasRole = (...roles: RoleName[]) => {
    if (!user?.roles) return false;
    return roles.some((r) => user.roles.includes(r));
  };

  const hasPermission = (code: string) => {
    if (!user?.permissions) return false;
    if (user.roles.includes('SUPER_ADMIN')) return true;
    return user.permissions.includes(code);
  };

  const primaryRole: RoleName | null = user?.roles?.includes('SUPER_ADMIN')
    ? 'SUPER_ADMIN'
    : user?.roles?.includes('MANAGER')
    ? 'MANAGER'
    : user?.roles?.includes('EMPLOYEE')
    ? 'EMPLOYEE'
    : user?.roles?.includes('CLIENT')
    ? 'CLIENT'
    : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        primaryRole,
        hasRole,
        hasPermission,
        login,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};

