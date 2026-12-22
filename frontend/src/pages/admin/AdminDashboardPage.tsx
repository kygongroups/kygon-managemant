import React from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  FolderKanban,
  IndianRupee,
  TrendingUp,
  Wallet,
  Receipt,
  AlertCircle,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { Card, CardHeader, PageHeader, StatCard, Button } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatCurrency, formatDate, formatDateTime, formatLabel } from '@/utils/format';

const CHART_COLORS = ['#DC2626', '#252525', '#16A34A', '#D97706', '#6B7280', '#991B1B'];

export const AdminDashboardPage: React.FC<{ data: Record<string, any> }> = ({ data }) => {
  const m = data.metrics || {};
  const charts = data.charts || {};
  const deadlines: any[] = data.upcomingDeadlines || [];
  const activities: any[] = data.recentActivities || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Command Center"
        subtitle="Company-wide real-time metrics across workforce, delivery, CRM, and finance."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/task-payments">
              <Button variant="secondary" size="sm">Task Payments</Button>
            </Link>
            <Link to="/reports">
              <Button variant="secondary" size="sm">View Reports</Button>
            </Link>
            <Link to="/projects">
              <Button size="sm">Manage Projects</Button>
            </Link>
          </div>
        }
      />

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Employees"
          value={m.totalEmployees ?? 0}
          subtext={`${m.activeEmployees ?? 0} active · ${m.totalDepartments ?? 0} departments`}
          icon={<Users className="h-5 w-5" />}
          accent="red"
        />
        <StatCard
          label="Total Projects"
          value={m.totalProjects ?? 0}
          subtext={`${m.activeProjects ?? 0} active · ${m.completedProjects ?? 0} completed · ${m.pendingProjects ?? 0} pending`}
          icon={<FolderKanban className="h-5 w-5" />}
          accent="neutral"
        />
        <StatCard
          label="Monthly Revenue Avg"
          value={formatCurrency(m.monthlyRevenueAvg ?? 0)}
          subtext={`Over ${m.revenueMonthCount ?? 0} mo · This mo: ${formatCurrency(m.monthlyRevenue ?? 0)}`}
          icon={<TrendingUp className="h-5 w-5" />}
          accent="green"
        />
        <StatCard
          label="Total Revenue"
          value={formatCurrency(m.totalRevenue ?? 0)}
          subtext={`After Budgets (${formatCurrency(m.totalProjectBudget ?? 0)}) & Expenses (${formatCurrency(m.totalExpenses ?? 0)})`}
          icon={<IndianRupee className="h-5 w-5" />}
          accent={Number(m.totalRevenue ?? 0) >= 0 ? 'green' : 'red'}
        />
        <StatCard
          label="Total Client Pay"
          value={formatCurrency(m.totalClientPay ?? 0)}
          subtext={`Paid across ${m.totalClients ?? 0} active clients`}
          icon={<Wallet className="h-5 w-5" />}
          accent="green"
        />
      </div>

      {/* Secondary KPI Strip — Client Pending Financial Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Client Pending Payments"
          value={formatCurrency(m.clientPendingPayments ?? 0)}
          subtext={
            Number(m.clientPendingCount ?? 0) > 0
              ? `Pending from ${m.clientPendingCount} client${Number(m.clientPendingCount) === 1 ? '' : 's'} (agreements − paid)`
              : 'All client agreements fully paid'
          }
          icon={<Clock className="h-5 w-5" />}
          accent={Number(m.clientPendingPayments ?? 0) > 0 ? 'orange' : 'green'}
        />
        <StatCard
          label="Completed Project Pending Payments"
          value={formatCurrency(m.completedProjectPendingPayments ?? 0)}
          subtext={
            Number(m.completedProjectPendingCount ?? 0) > 0
              ? `${m.completedProjectPendingCount} completed project${Number(m.completedProjectPendingCount) === 1 ? '' : 's'} across ${m.completedProjectPendingClientCount ?? 0} client${Number(m.completedProjectPendingClientCount ?? 0) === 1 ? '' : 's'}`
              : 'No pending dues on completed projects'
          }
          icon={<AlertCircle className="h-5 w-5" />}
          accent={Number(m.completedProjectPendingPayments ?? 0) > 0 ? 'red' : 'green'}
        />
        <StatCard
          label="Total Outstanding Client Amount"
          value={formatCurrency(m.totalOutstandingClientAmount ?? 0)}
          subtext={
            Number(m.totalOutstandingClientCount ?? 0) > 0
              ? `Combined pending across ${m.totalOutstandingClientCount} client${Number(m.totalOutstandingClientCount) === 1 ? '' : 's'}`
              : 'No outstanding client balances'
          }
          icon={<Receipt className="h-5 w-5" />}
          accent={Number(m.totalOutstandingClientAmount ?? 0) > 0 ? 'orange' : 'green'}
        />
      </div>

      {/* Revenue vs Expenses & Department Performance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Monthly Revenue vs Expenses" subtitle="Last 6 months collected payments & recorded expenses" />
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlyFinance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#6B7280' }} />
                <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Legend />
                <Bar dataKey="revenue" name="Revenue" fill="#DC2626" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#252525" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Department Performance" subtitle="Average project progress & headcount by department" />
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.departmentPerformance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#6B7280' }} />
                <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="avgProgress" name="Avg Progress %" fill="#DC2626" radius={[4, 4, 0, 0]} />
                <Bar dataKey="members" name="Members" fill="#6B7280" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Project Status, Task Status, Employee Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Project Status" />
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={(charts.projectStatus || []).map((x: any) => ({ ...x, name: formatLabel(x.label) }))}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={45}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {(charts.projectStatus || []).map((_: any, i: number) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Task Distribution" />
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={(charts.taskStatus || []).map((x: any) => ({ ...x, name: formatLabel(x.label) }))}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={45}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {(charts.taskStatus || []).map((_: any, i: number) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="7-Day Work Report Activity" />
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.employeeActivity || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6B7280' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6B7280' }} />
                <Tooltip />
                <Area type="monotone" dataKey="count" name="Reports" stroke="#DC2626" fill="#FEE2E2" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Upcoming Deadlines & Recent Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Upcoming Deadlines"
            subtitle="Active projects and tasks sorted by due date"
            action={<Link to="/tasks" className="text-xs font-semibold text-[#DC2626] hover:underline">View All</Link>}
          />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {deadlines.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">No upcoming deadlines.</p>
            ) : (
              deadlines.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-semibold text-[#252525] dark:bg-gray-800 dark:text-gray-200">
                        {d.type}
                      </span>
                      <p className="truncate text-sm font-medium text-[#252525] dark:text-white">{d.title}</p>
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B7280] flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Due {formatDate(d.dueDate)}
                      {d.overdue && <span className="text-[#991B1B] font-semibold ml-1">(Overdue)</span>}
                    </p>
                  </div>
                  <StatusBadge value={d.status} />
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Recent Audit Activity"
            subtitle="Latest tracked operational changes"
            action={<Link to="/audit-logs" className="text-xs font-semibold text-[#DC2626] hover:underline">Audit Logs</Link>}
          />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {activities.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">No recent activities recorded.</p>
            ) : (
              activities.map((a) => (
                <div key={a.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#DC2626]">{formatLabel(a.action)}</span>
                    <span className="text-[11px] text-[#6B7280]">{formatDateTime(a.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#252525] dark:text-gray-200">{a.details || a.entityType}</p>
                  <p className="text-[11px] text-[#6B7280]">{a.actorEmail || 'System'}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

