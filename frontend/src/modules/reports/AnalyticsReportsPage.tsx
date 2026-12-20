import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { dashboardService } from '@/services/dashboardService';
import { departmentService } from '@/services/departmentService';
import { projectService } from '@/services/projectService';
import { Button, Card, CardHeader, ErrorState, Input, Label, LoadingState, PageHeader, Select, StatCard } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatCurrency, getErrorMessage, triggerBlobDownload } from '@/utils/format';

export const AnalyticsReportsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const isAdmin = hasRole('SUPER_ADMIN');

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [projectId, setProjectId] = useState('');

  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ['analytics-reports', fromDate, toDate, departmentId, projectId],
    queryFn: () =>
      dashboardService.getReports({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        departmentId: departmentId || undefined,
        projectId: projectId || undefined,
      }),
  });

  const { data: departments = [] } = useQuery({ queryKey: ['departments'], queryFn: departmentService.list });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: () => projectService.list() });

  const handleExport = async (type: string) => {
    try {
      const blob = await dashboardService.exportCsv(type);
      triggerBlobDownload(blob, `kygon-${type}-report.csv`);
      showToast(`Exported ${type} CSV`, 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const totals = report?.totals || {};
  const empPerf: any[] = report?.employeePerformance || [];
  const projPerf: any[] = report?.projectPerformance || [];
  const financeTimeline: any[] = report?.financeTimeline || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Business Analytics"
        subtitle="Live database analytics across projects, workforce, CRM, attendance, and finance."
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print / PDF
            </Button>
            <Button variant="secondary" size="sm" onClick={() => handleExport('employees')}>
              <Download className="h-4 w-4" /> Employees CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => handleExport('projects')}>
              <Download className="h-4 w-4" /> Projects CSV
            </Button>
            {isAdmin && (
              <Button size="sm" onClick={() => handleExport('invoices')}>
                <Download className="h-4 w-4" /> Invoices CSV
              </Button>
            )}
          </div>
        }
      />

      <Card className="p-4 no-print">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <Label>From Date</Label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div>
            <Label>To Date</Label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div>
            <Label>Department</Label>
            <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Project</Label>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {isLoading ? (
        <LoadingState label="Generating database reports..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Revenue (Period)" value={formatCurrency(totals.revenue ?? 0)} icon={<Download className="h-5 w-5" />} accent="green" />
            <StatCard label="Expenses (Period)" value={formatCurrency(totals.expenses ?? 0)} icon={<Download className="h-5 w-5" />} accent="red" />
            <StatCard label="Attendance Records" value={totals.attendanceRecords ?? 0} icon={<Download className="h-5 w-5" />} accent="neutral" />
            <StatCard label="Work Reports Submitted" value={totals.workReportsSubmitted ?? 0} icon={<Download className="h-5 w-5" />} accent="orange" />
          </div>

          <Card>
            <CardHeader
              title="Revenue vs Expenses Trend"
              action={
                <div className="flex gap-2 no-print">
                  <Button variant="ghost" size="sm" onClick={() => handleExport('attendance')}>Attendance CSV</Button>
                  <Button variant="ghost" size="sm" onClick={() => handleExport('work-reports')}>Work Reports CSV</Button>
                  {isAdmin && <Button variant="ghost" size="sm" onClick={() => handleExport('expenses')}>Expenses CSV</Button>}
                </div>
              }
            />
            <div className="h-72 p-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeTimeline}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#6B7280' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} />
                  <Tooltip formatter={(v: number) => formatCurrency(v)} />
                  <Legend />
                  <Bar dataKey="revenue" name="Collected Revenue" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#252525" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <CardHeader title="Employee Performance Summary" />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                    <tr>
                      <th className="px-4 py-2.5">Employee</th>
                      <th className="px-4 py-2.5">Tasks Done</th>
                      <th className="px-4 py-2.5">Hours</th>
                      <th className="px-4 py-2.5">Attendance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                    {empPerf.map((e) => (
                      <tr key={e.employeeCode}>
                        <td className="px-4 py-2.5 font-medium">{e.name} <span className="text-[#6B7280]">({e.employeeCode})</span></td>
                        <td className="px-4 py-2.5">{e.completedTasks} / {e.assignedTasks}</td>
                        <td className="px-4 py-2.5 font-semibold text-[#DC2626]">{e.hoursLogged}h</td>
                        <td className="px-4 py-2.5">{e.attendanceDays}d</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader title="Project Performance & Cost" />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                    <tr>
                      <th className="px-4 py-2.5">Project</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Progress</th>
                      <th className="px-4 py-2.5">Budget / Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                    {projPerf.map((p) => (
                      <tr key={p.code}>
                        <td className="px-4 py-2.5 font-medium">{p.code} — {p.name}</td>
                        <td className="px-4 py-2.5"><StatusBadge value={p.status} /></td>
                        <td className="px-4 py-2.5 font-semibold">{p.progress}% ({p.tasksCompleted}/{p.tasksTotal})</td>
                        <td className="px-4 py-2.5">{formatCurrency(p.budget)} / <span className="text-[#DC2626]">{formatCurrency(p.expenses)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};

