import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginPage } from '@/pages/auth/LoginPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { authService } from '@/services/authService';
import { tokenStorage } from '@/services/apiClient';

function renderWithProviders(ui: React.ReactElement, initialEntries = ['/login']) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

describe('Kygon Frontend Core UI & Security', () => {
  beforeEach(() => {
    tokenStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders Primary Red button and semantic status badges', () => {
    render(
      <div>
        <Button>Save Changes</Button>
        <StatusBadge value="COMPLETED" />
        <StatusBadge value="OVERDUE" />
      </div>
    );
    const btn = screen.getByRole('button', { name: /save changes/i });
    expect(btn.className).toContain('bg-[#DC2626]');
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
  });

  it('validates login form and logs in through authService', async () => {
    const loginSpy = vi.spyOn(authService, 'login').mockResolvedValue({
      accessToken: 'jwt-access',
      refreshToken: 'jwt-refresh',
      user: {
        id: '1',
        email: 'admin@kygon.com',
        fullName: 'Kygon Admin',
        roles: ['SUPER_ADMIN'],
        permissions: ['USER_MANAGE'],
      },
    });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Admin Workspace</div>} />
      </Routes>
    );

    fireEvent.change(screen.getByLabelText(/work email/i), { target: { value: 'admin@kygon.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'TestPass@2026' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith('admin@kygon.com', 'TestPass@2026');
    });
  });

  it('redirects unauthenticated users to /login on protected routes', () => {
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<div>Login Screen</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<div>Secret Dashboard</div>} />
        </Route>
      </Routes>,
      ['/dashboard']
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('enforces role-based route protection against client users accessing admin settings', async () => {
    tokenStorage.setTokens('tok', 'ref');
    tokenStorage.setStoredUser({
      id: 'c1',
      email: 'client@acme.com',
      fullName: 'Sophia Laurent',
      roles: ['CLIENT'],
      permissions: [],
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      id: 'c1',
      email: 'client@acme.com',
      fullName: 'Sophia Laurent',
      roles: ['CLIENT'],
      permissions: [],
    });

    renderWithProviders(
      <Routes>
        <Route path="/dashboard" element={<div>Client Portal</div>} />
        <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />}>
          <Route path="/settings" element={<div>Super Admin Settings</div>} />
        </Route>
      </Routes>,
      ['/settings']
    );

    await waitFor(() => {
      expect(screen.getByText('Client Portal')).toBeInTheDocument();
      expect(screen.queryByText('Super Admin Settings')).not.toBeInTheDocument();
    });
  });
});

