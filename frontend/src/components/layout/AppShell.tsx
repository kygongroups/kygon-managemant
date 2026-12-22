import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Users,
  Building2,
  FolderKanban,
  FolderGit2,
  Sparkles,
  CheckSquare,
  Briefcase,
  Target,
  Wallet,
  CalendarClock,
  ClipboardCheck,
  FileText,
  BarChart3,
  Bell,
  Settings,
  ShieldAlert,
  UserCircle,
  IndianRupee,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { notificationService } from '@/services/notificationService';
import { KygonLogo } from '@/components/common/KygonLogo';
import { cn, formatLabel } from '@/utils/format';
import type { RoleName } from '@/types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: RoleName[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['SUPER_ADMIN', 'MANAGER', 'EMPLOYEE', 'CLIENT'] },
  { label: 'Employees', to: '/employees', icon: Users, roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Departments', to: '/departments', icon: Building2, roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Projects', to: '/projects', icon: FolderKanban, roles: ['SUPER_ADMIN', 'MANAGER', 'CLIENT'] },
  { label: 'My Product', to: '/my-project', icon: FolderGit2, roles: ['SUPER_ADMIN', 'MANAGER', 'CLIENT'] },
  { label: 'Client Interest', to: '/client-interest', icon: Sparkles, roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Tasks', to: '/tasks', icon: CheckSquare, roles: ['SUPER_ADMIN', 'MANAGER', 'EMPLOYEE'] },
  { label: 'Task Payments', to: '/task-payments', icon: IndianRupee, roles: ['SUPER_ADMIN'] },
  { label: 'Clients', to: '/clients', icon: Briefcase, roles: ['SUPER_ADMIN', 'MANAGER', 'CLIENT'] },
  { label: 'CRM & Pipeline', to: '/crm', icon: Target, roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Finance', to: '/finance', icon: Wallet, roles: ['SUPER_ADMIN', 'CLIENT'] },
  { label: 'HR & Attendance', to: '/hr', icon: CalendarClock, roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Work Reports', to: '/work-reports', icon: ClipboardCheck, roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Documents', to: '/documents', icon: FileText, roles: ['SUPER_ADMIN', 'MANAGER', 'CLIENT'] },
  { label: 'Reports & Analytics', to: '/reports', icon: BarChart3, roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Notifications', to: '/notifications', icon: Bell, roles: ['SUPER_ADMIN', 'MANAGER', 'EMPLOYEE', 'CLIENT'] },
  { label: 'Audit Logs', to: '/audit-logs', icon: ShieldAlert, roles: ['SUPER_ADMIN'] },
  { label: 'Admin Settings', to: '/settings', icon: Settings, roles: ['SUPER_ADMIN'] },
  { label: 'My Profile', to: '/profile', icon: UserCircle, roles: ['SUPER_ADMIN', 'MANAGER', 'EMPLOYEE', 'CLIENT'] },
];

export const AppShell: React.FC = () => {
  const { user, primaryRole, hasRole, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: unreadCount = 0 } = useQuery({
    queryKey: ['notifications-unread-count'],
    queryFn: notificationService.unreadCount,
    refetchInterval: 30000,
    enabled: Boolean(user),
  });

  const visibleNav = NAV_ITEMS.filter((item) => hasRole(...item.roles));

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderLinks = (isMobile = false) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
      {visibleNav.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => isMobile && setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-[#FEE2E2] text-[#DC2626] dark:bg-red-950/50 dark:text-red-400'
                  : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#252525] dark:text-gray-400 dark:hover:bg-[#25272E] dark:hover:text-gray-100'
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-[#DC2626]" />
                )}
                <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-[#DC2626] dark:text-red-400' : '')} />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span
                    className={cn(
                      'ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[10px] font-semibold text-white',
                      collapsed && !isMobile && 'absolute right-1 top-1 h-4 min-w-[16px] px-1'
                    )}
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#F9FAFB] text-[#252525] dark:bg-[#141416] dark:text-gray-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col border-r border-[#E5E7EB] bg-white transition-all duration-200 dark:border-[#2E3038] dark:bg-[#1D1E22] no-print',
          collapsed ? 'w-[76px]' : 'w-64'
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center border-b border-[#E5E7EB] dark:border-[#2E3038]',
            collapsed ? 'justify-center gap-1 px-2' : 'justify-between px-4'
          )}
        >
          <KygonLogo collapsed={collapsed} />
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#252525] dark:hover:bg-gray-800"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderLinks(false)}

        <div className="border-t border-[#E5E7EB] p-3 dark:border-[#2E3038]">
          {!collapsed && user && (
            <div className="mb-2 rounded-lg bg-[#F9FAFB] px-3 py-2 dark:bg-[#16171B]">
              <p className="truncate text-xs font-semibold text-[#252525] dark:text-white">{user.fullName}</p>
              <p className="truncate text-[11px] text-[#DC2626] font-medium">{formatLabel(primaryRole)}</p>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#DC2626] dark:text-gray-400 dark:hover:bg-red-950/50 dark:hover:text-red-400 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white dark:bg-[#1D1E22] border-r border-[#E5E7EB] dark:border-[#2E3038]">
            <div className="flex h-16 items-center justify-between border-b border-[#E5E7EB] px-4 dark:border-[#2E3038]">
              <KygonLogo />
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#F3F4F6]"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderLinks(true)}
            <div className="border-t border-[#E5E7EB] p-3 dark:border-[#2E3038]">
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#DC2626] hover:bg-[#FEE2E2]"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-white/95 px-4 backdrop-blur sm:px-6 dark:border-[#2E3038] dark:bg-[#1D1E22]/95 no-print">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F3F4F6] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-[#DC2626]" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] dark:text-gray-400">
                Kygon Operations Workspace
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={toggleTheme}
              className="rounded-lg border border-[#E5E7EB] bg-white p-2 text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#252525] dark:border-[#343742] dark:bg-[#23252C] dark:text-gray-300"
              aria-label="Toggle theme"
              title={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <button
              onClick={() => navigate('/notifications')}
              className="relative rounded-lg border border-[#E5E7EB] bg-white p-2 text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#DC2626] dark:border-[#343742] dark:bg-[#23252C] dark:text-gray-300"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 hover:bg-[#F9FAFB] dark:border-[#343742] dark:bg-[#23252C]"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FEE2E2] text-xs font-bold text-[#DC2626]">
                {user?.fullName?.charAt(0)?.toUpperCase() || 'K'}
              </div>
              <div className="hidden md:block text-left leading-tight">
                <p className="text-xs font-semibold text-[#252525] dark:text-white">{user?.fullName}</p>
                <p className="text-[11px] text-[#6B7280] dark:text-gray-400">{user?.email}</p>
              </div>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

