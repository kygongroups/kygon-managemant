import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckSquare,
  CalendarClock,
  FolderKanban,
  Bell,
  Clock,
  FileCheck2,
  LogIn,
  LogOut,
} from 'lucide-react';
import { Button, Card, CardHeader, PageHeader, StatCard } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { hrService } from '@/services/hrService';
import { useToast } from '@/contexts/ToastContext';
import { formatDate, getErrorMessage } from '@/utils/format';

export const EmployeeDashboardPage: React.FC<{ data: Record<string, any> }> = ({ data }) => {
  const m = data.metrics || {};
  const deadlines: any[] = data.upcomingDeadlines || [];
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const checkInMutation = useMutation({
    mutationFn: () => hrService.checkIn(),
    onSuccess: () => {
      showToast('Checked in successfully', 'success');
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-today'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const checkOutMutation = useMutation({
    mutationFn: () => hrService.checkOut(),
    onSuccess: () => {
      showToast('Checked out successfully', 'success');
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-today'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Workspace"
        subtitle="Track your assigned tasks, project deliverables, attendance, and daily reports."
        actions={
          <div className="flex flex-wrap gap-2">
            {!m.checkedInToday && (
              <Button
                size="sm"
                loading={checkInMutation.isPending}
                onClick={() => checkInMutation.mutate()}
              >
                <LogIn className="h-4 w-4" /> Check In Now
              </Button>
            )}
            {m.checkedInToday && !m.checkedOutToday && (
              <Button
                variant="secondary"
                size="sm"
                loading={checkOutMutation.isPending}
                onClick={() => checkOutMutation.mutate()}
              >
                <LogOut className="h-4 w-4" /> Check Out
              </Button>
            )}
            <Link to="/work-reports">
              <Button variant={m.dailyReportSubmittedToday ? 'secondary' : 'primary'} size="sm">
                <FileCheck2 className="h-4 w-4" />
                {m.dailyReportSubmittedToday ? 'View Daily Report' : 'Submit Daily Report'}
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="My Assigned Tasks" value={m.myTasks ?? 0} subtext={`${m.todaysTasks ?? 0} due today · ${m.overdueTasks ?? 0} overdue`} icon={<CheckSquare className="h-5 w-5" />} accent="red" />
        <StatCard label="Completed Tasks" value={m.completedTasks ?? 0} subtext={`Across ${m.currentProjects ?? 0} active projects`} icon={<FolderKanban className="h-5 w-5" />} accent="green" />
        <StatCard
          label="Attendance & Leave"
          value={m.checkedInToday ? (m.checkedOutToday ? 'Checked Out' : 'Checked In') : 'Not Checked In'}
          subtext={`Leave Balance: ${m.leaveBalance ?? 0} days`}
          icon={<CalendarClock className="h-5 w-5" />}
          accent={m.checkedInToday ? 'green' : 'orange'}
        />
        <StatCard label="Unread Notifications" value={m.unreadNotifications ?? 0} subtext={m.dailyReportSubmittedToday ? 'Daily report submitted' : 'Daily report pending'} icon={<Bell className="h-5 w-5" />} accent="neutral" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Upcoming Task Deadlines"
            action={<Link to="/tasks" className="text-xs font-semibold text-[#DC2626] hover:underline">Open Task Board</Link>}
          />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {deadlines.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">You have no pending task deadlines.</p>
            ) : (
              deadlines.map((d) => (
                <div key={d.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-[#252525] dark:text-white">{d.title}</p>
                    <p className="text-xs text-[#6B7280] flex items-center gap-1 mt-0.5">
                      <Clock className="h-3 w-3" /> Due {formatDate(d.dueDate)}
                      {d.overdue && <span className="text-[#991B1B] font-semibold ml-1">Overdue</span>}
                    </p>
                  </div>
                  <StatusBadge value={d.status} />
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Quick Actions" />
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
            <Link to="/tasks" className="rounded-lg border border-[#E5E7EB] p-4 hover:border-[#DC2626] transition-colors dark:border-[#2E3038]">
              <p className="text-sm font-semibold text-[#252525] dark:text-white">Update Task Status</p>
              <p className="mt-1 text-xs text-[#6B7280]">Kanban, table, and calendar views</p>
            </Link>
            <Link to="/hr" className="rounded-lg border border-[#E5E7EB] p-4 hover:border-[#DC2626] transition-colors dark:border-[#2E3038]">
              <p className="text-sm font-semibold text-[#252525] dark:text-white">Apply for Leave</p>
              <p className="mt-1 text-xs text-[#6B7280]">Balance: {m.leaveBalance ?? 0} days available</p>
            </Link>
            <Link to="/work-reports" className="rounded-lg border border-[#E5E7EB] p-4 hover:border-[#DC2626] transition-colors dark:border-[#2E3038]">
              <p className="text-sm font-semibold text-[#252525] dark:text-white">Daily Work Report</p>
              <p className="mt-1 text-xs text-[#6B7280]">Log completed tasks & hours spent</p>
            </Link>
            <Link to="/documents" className="rounded-lg border border-[#E5E7EB] p-4 hover:border-[#DC2626] transition-colors dark:border-[#2E3038]">
              <p className="text-sm font-semibold text-[#252525] dark:text-white">Shared Documents</p>
              <p className="mt-1 text-xs text-[#6B7280]">Company policies & project files</p>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};

