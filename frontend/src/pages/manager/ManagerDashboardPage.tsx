import React from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  Users,
  CheckCircle2,
  AlertTriangle,
  CalendarCheck,
  ClipboardCheck,
  Clock,
  IndianRupee,
  Wallet,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, Legend } from 'recharts';
import { Button, Card, CardHeader, PageHeader, StatCard } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatCurrency, formatDate, formatDateTime, formatLabel } from '@/utils/format';

const COLORS = ['#DC2626', '#252525', '#16A34A', '#D97706', '#6B7280'];

export const ManagerDashboardPage: React.FC<{ data: Record<string, any> }> = ({ data }) => {
  const m = data.metrics || {};
  const charts = data.charts || {};
  const projectProgress: any[] = charts.projectProgress || [];
  const deadlines: any[] = data.upcomingDeadlines || [];
  const activities: any[] = data.recentActivities || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manager Operations Hub"
        subtitle="Track assigned projects, team deliverables, attendance, and approvals."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/client-interest">
              <Button variant="secondary" size="sm">Client Interest</Button>
            </Link>
            <Link to="/projects">
              <Button variant="secondary" size="sm">Projects</Button>
            </Link>
            <Link to="/tasks">
              <Button size="sm">Manage Tasks</Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Assigned Projects" value={m.assignedProjects ?? 0} icon={<FolderKanban className="h-5 w-5" />} accent="red" />
        <StatCard
          label="Total Tasks Completed"
          value={m.totalTasksCompleted ?? m.completedTasks ?? 0}
          subtext={`${m.myCompletedTasks ?? 0} personal · ${m.completedTasks ?? 0} team`}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="green"
        />
        <StatCard
          label="Pending Tasks"
          value={m.pendingTasks ?? 0}
          subtext={`${m.myAssignedTasks ?? 0} assigned to me`}
          icon={<Clock className="h-5 w-5" />}
          accent="neutral"
        />
        <StatCard
          label="Overdue Tasks"
          value={m.overdueTasks ?? 0}
          subtext={`${m.pendingLeaveApprovals ?? 0} leave approvals · ${m.pendingWorkReports ?? 0} reports`}
          icon={<AlertTriangle className="h-5 w-5" />}
          accent="orange"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Team Members"
          value={m.teamMembers ?? 0}
          subtext={`${m.teamPresentToday ?? 0} checked in today`}
          icon={<Users className="h-5 w-5" />}
          accent="neutral"
        />
        <StatCard
          label="Team Attendance Today"
          value={m.teamPresentToday ?? 0}
          subtext="Checked-in direct reports & department staff"
          icon={<CalendarCheck className="h-5 w-5" />}
          accent="green"
        />
        <StatCard
          label="Pending Reviews & Approvals"
          value={(m.pendingLeaveApprovals ?? 0) + (m.pendingWorkReports ?? 0)}
          subtext={`${m.pendingLeaveApprovals ?? 0} leaves · ${m.pendingWorkReports ?? 0} work reports`}
          icon={<ClipboardCheck className="h-5 w-5" />}
          accent="red"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Earned"
          value={formatCurrency(m.totalEarned ?? 0)}
          subtext={`${m.myPaymentCount ?? 0} approved task payout${Number(m.myPaymentCount ?? 0) === 1 ? '' : 's'}`}
          icon={<Wallet className="h-5 w-5" />}
          accent="green"
        />
        <StatCard
          label="Paid"
          value={formatCurrency(m.paidAmount ?? 0)}
          subtext="Completed task payouts received"
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="green"
        />
        <StatCard
          label="Pending Payout"
          value={formatCurrency(m.approvedPayableAmount ?? 0)}
          subtext="Approved work awaiting payout"
          icon={<IndianRupee className="h-5 w-5" />}
          accent={Number(m.approvedPayableAmount ?? 0) > 0 ? 'orange' : 'neutral'}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Project Completion Progress" subtitle="Completion percentage across assigned projects" />
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={projectProgress}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#6B7280' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#6B7280' }} />
                <Tooltip />
                <Bar dataKey="progress" name="Progress %" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Team Task Breakdown" />
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={(charts.taskStatus || []).map((x: any) => ({ ...x, name: formatLabel(x.label) }))}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={50}
                  outerRadius={85}
                  paddingAngle={3}
                >
                  {(charts.taskStatus || []).map((_: any, i: number) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Upcoming Deadlines" />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {deadlines.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">No upcoming deadlines.</p>
            ) : (
              deadlines.map((d) => (
                <div key={d.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-[#252525] dark:text-white">{d.title}</p>
                    <p className="text-xs text-[#6B7280] flex items-center gap-1 mt-0.5">
                      <Clock className="h-3 w-3" /> Due {formatDate(d.dueDate)}
                    </p>
                  </div>
                  <StatusBadge value={d.status} />
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Recent Activities" />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {activities.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">No recent activities.</p>
            ) : (
              activities.map((a) => (
                <div key={a.id} className="px-5 py-3">
                  <div className="flex justify-between">
                    <span className="text-xs font-semibold text-[#DC2626]">{formatLabel(a.action)}</span>
                    <span className="text-[11px] text-[#6B7280]">{formatDateTime(a.createdAt)}</span>
                  </div>
                  <p className="text-xs text-[#252525] dark:text-gray-200 mt-0.5">{a.details}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

