import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  IndianRupee,
  Plus,
  RotateCcw,
  Search,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { taskService } from '@/services/taskService';
import { employeeService } from '@/services/employeeService';
import { projectService } from '@/services/projectService';
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  Label,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatCard,
  Textarea,
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatFileSize,
  formatLabel,
  getErrorMessage,
  triggerBlobDownload,
} from '@/utils/format';
import type { EmployeeTaskSummary, Task, TaskPriority } from '@/types';

const PAYMENT_FILTERS = [
  '',
  'NOT_SUBMITTED',
  'SUBMITTED',
  'UNDER_REVIEW',
  'REVISION_REQUIRED',
  'APPROVED',
  'PAYMENT_PENDING',
  'PAID',
];

const PRIORITIES: TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export const OwnerTaskPaymentsPage: React.FC = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'submissions' | 'employees' | 'ledger'>('submissions');
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [reviewTaskId, setReviewTaskId] = useState<string | null>(null);
  const [payModalTask, setPayModalTask] = useState<Task | null>(null);
  const [selectedEmpHistory, setSelectedEmpHistory] = useState<EmployeeTaskSummary | null>(null);

  const [reviewComment, setReviewComment] = useState('');
  const [payForm, setPayForm] = useState({
    status: 'PAID' as 'PAYMENT_PENDING' | 'PAID',
    paymentMethod: 'BANK_TRANSFER',
    paymentReference: '',
    notes: '',
  });

  const [assignForm, setAssignForm] = useState({
    title: '',
    employeeId: '',
    projectId: '',
    description: '',
    requirements: '',
    taskAmount: '',
    priority: 'MEDIUM' as TaskPriority,
    dueDate: '',
  });

  const [empForm, setEmpForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    joiningDate: new Date().toISOString().slice(0, 10),
    initialPassword: '',
  });

  const { data: overview, isLoading, error, refetch } = useQuery({
    queryKey: ['owner-task-payments'],
    queryFn: taskService.ownerPaymentsOverview,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees-compact'],
    queryFn: employeeService.listCompact,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-for-tasks'],
    queryFn: () => projectService.list({ archived: false }),
  });

  const { data: reviewDetail } = useQuery({
    queryKey: ['task-detail', reviewTaskId],
    queryFn: () => taskService.getById(reviewTaskId!),
    enabled: Boolean(reviewTaskId),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['owner-task-payments'] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['employees'] });
    queryClient.invalidateQueries({ queryKey: ['employees-compact'] });
    if (reviewTaskId) {
      queryClient.invalidateQueries({ queryKey: ['task-detail', reviewTaskId] });
    }
  };

  const assignMutation = useMutation({
    mutationFn: () =>
      taskService.create({
        title: assignForm.title,
        projectId: assignForm.projectId || undefined,
        description: assignForm.description || undefined,
        requirements: assignForm.requirements || undefined,
        priority: assignForm.priority,
        status: 'ASSIGNED',
        dueDate: assignForm.dueDate || undefined,
        taskAmount: Number(assignForm.taskAmount || 0),
        assigneeIds: assignForm.employeeId ? [assignForm.employeeId] : [],
      }),
    onSuccess: () => {
      showToast('Task assigned to employee with payment amount', 'success');
      setAssignModalOpen(false);
      setAssignForm({
        title: '',
        employeeId: '',
        projectId: '',
        description: '',
        requirements: '',
        taskAmount: '',
        priority: 'MEDIUM',
        dueDate: '',
      });
      invalidateAll();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const createEmpMutation = useMutation({
    mutationFn: () =>
      employeeService.create({
        firstName: empForm.firstName,
        lastName: empForm.lastName,
        email: empForm.email,
        phone: empForm.phone || undefined,
        joiningDate: empForm.joiningDate,
        employmentStatus: 'ACTIVE',
        employmentType: 'FULL_TIME',
        createUserAccount: true,
        role: 'EMPLOYEE',
        initialPassword: empForm.initialPassword,
      }),
    onSuccess: (created) => {
      showToast(`Employee account created for ${created.fullName}`, 'success');
      setEmpModalOpen(false);
      setEmpForm({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        joiningDate: new Date().toISOString().slice(0, 10),
        initialPassword: '',
      });
      invalidateAll();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const reviewMutation = useMutation({
    mutationFn: (payload: { id: string; action: 'UNDER_REVIEW' | 'APPROVE' | 'REVISION_REQUIRED'; comment?: string }) =>
      taskService.reviewSubmission(payload.id, {
        action: payload.action,
        reviewComment: payload.comment || undefined,
      }),
    onSuccess: () => {
      showToast('Task review updated', 'success');
      setReviewComment('');
      setReviewTaskId(null);
      invalidateAll();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const paymentStatusMutation = useMutation({
    mutationFn: () =>
      taskService.updatePaymentStatus(payModalTask!.id, {
        status: payForm.status,
        paymentMethod: payForm.paymentMethod,
        paymentReference: payForm.paymentReference || undefined,
        notes: payForm.notes || undefined,
      }),
    onSuccess: () => {
      showToast('Employee task payment updated', 'success');
      setPayModalTask(null);
      setPayForm({ status: 'PAID', paymentMethod: 'BANK_TRANSFER', paymentReference: '', notes: '' });
      invalidateAll();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const filteredTasks = useMemo(() => {
    const tasks = overview?.tasks || [];
    return tasks.filter((t) => {
      if (paymentFilter && (t.paymentStatus || 'NOT_SUBMITTED') !== paymentFilter) return false;
      if (employeeFilter && !t.assignees.some((a) => a.employeeId === employeeFilter)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const empMatch = t.assignees.some((a) => a.fullName.toLowerCase().includes(q));
        if (
          !t.title.toLowerCase().includes(q) &&
          !(t.description || '').toLowerCase().includes(q) &&
          !empMatch
        ) {
          return false;
        }
      }
      return true;
    });
  }, [overview, paymentFilter, employeeFilter, search]);

  if (isLoading) return <LoadingState label="Loading Owner Task Assignment & Payment Center..." />;
  if (error || !overview) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Owner Task Assignment & Employee Payments"
        subtitle="Assign paid tasks to employees, review submitted work, authorize payouts, and track employee history."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setEmpModalOpen(true)}>
              <UserPlus className="h-4 w-4" /> Create Employee Login
            </Button>
            <Button onClick={() => setAssignModalOpen(true)}>
              <Plus className="h-4 w-4" /> Assign Task & Amount
            </Button>
          </div>
        }
      />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Assigned Payable Tasks"
          value={formatCurrency(overview.totalAssignedValue)}
          subtext={`${overview.payableTasksCount} tasks with payout configured`}
          icon={<ClipboardCheck className="h-5 w-5" />}
          accent="red"
        />
        <StatCard
          label="Pending Submissions"
          value={overview.pendingReviewCount}
          subtext={`Value under review: ${formatCurrency(overview.pendingReviewValue)}`}
          icon={<Clock className="h-5 w-5" />}
          accent="orange"
        />
        <StatCard
          label="Approved & Pending Payout"
          value={formatCurrency(overview.approvedPayableValue)}
          subtext="Authorized payables awaiting settlement"
          icon={<IndianRupee className="h-5 w-5" />}
          accent="orange"
        />
        <StatCard
          label="Total Paid to Employees"
          value={formatCurrency(overview.totalPaidValue)}
          subtext="Settled employee task payouts"
          icon={<Wallet className="h-5 w-5" />}
          accent="green"
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-1 dark:border-[#2E3038] dark:bg-[#1D1E22]">
          {(
            [
              { id: 'submissions', label: 'Task Assignments & Submissions' },
              { id: 'employees', label: 'Employee History & Balances' },
              { id: 'ledger', label: 'Approved Payment Ledger' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-[#DC2626] text-white'
                  : 'text-[#6B7280] hover:text-[#252525] dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'submissions' && (
        <>
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
                <Input
                  placeholder="Search task title or employee..."
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)}>
                <option value="">All Employees</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </Select>
              <Select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
                {PAYMENT_FILTERS.map((s) => (
                  <option key={s || 'all'} value={s}>
                    {s ? `Payment: ${formatLabel(s)}` : 'All Payment Statuses'}
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {filteredTasks.length === 0 ? (
              <EmptyState
                title="No tasks match filters"
                description="Assign a task to an employee and set the payable task amount to begin."
                action={
                  <Button size="sm" onClick={() => setAssignModalOpen(true)}>
                    Assign Task
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                    <tr>
                      <th className="px-4 py-3">Task & Description</th>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Deadline</th>
                      <th className="px-4 py-3 text-right">Task Amount</th>
                      <th className="px-4 py-3">Task Status</th>
                      <th className="px-4 py-3">Payment Status</th>
                      <th className="px-4 py-3 text-right">Owner Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                    {filteredTasks.map((t) => {
                      const pStatus = t.paymentStatus || 'NOT_SUBMITTED';
                      const canReview = pStatus === 'SUBMITTED' || pStatus === 'UNDER_REVIEW';
                      const canPay = (t.taskAmount || 0) > 0 && (pStatus === 'APPROVED' || pStatus === 'PAYMENT_PENDING');
                      return (
                        <tr key={t.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                          <td className="px-4 py-3 max-w-xs">
                            <p className="font-semibold text-sm text-[#252525] dark:text-white">{t.title}</p>
                            <p className="text-[11px] text-[#6B7280] line-clamp-2">
                              {t.description || t.requirements || 'No description'}
                            </p>
                            {(t.attachmentCount || 0) > 0 && (
                              <span className="mt-1 inline-block rounded bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-semibold text-[#DC2626]">
                                {t.attachmentCount} file{t.attachmentCount === 1 ? '' : 's'} attached
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {t.assignees.length === 0 ? (
                              <span className="text-[#6B7280]">Unassigned</span>
                            ) : (
                              t.assignees.map((a) => (
                                <div key={a.employeeId}>
                                  <p className="font-medium text-[#252525] dark:text-gray-200">{a.fullName}</p>
                                  <p className="text-[11px] text-[#DC2626] font-mono">{a.employeeCode}</p>
                                </div>
                              ))
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={t.overdue ? 'font-semibold text-[#991B1B]' : 'text-[#6B7280]'}>
                              {formatDate(t.dueDate)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-[#252525] dark:text-white whitespace-nowrap">
                            {formatCurrency(t.taskAmount ?? 0)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge value={t.status} />
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge value={pStatus} />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setReviewComment('');
                                  setReviewTaskId(t.id);
                                }}
                              >
                                <Eye className="h-3.5 w-3.5" /> {canReview ? 'Review' : 'Details'}
                              </Button>
                              {canReview && (
                                <Button
                                  size="sm"
                                  onClick={() => reviewMutation.mutate({ id: t.id, action: 'APPROVE' })}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                                </Button>
                              )}
                              {canPay && (
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setPayModalTask(t);
                                    setPayForm({
                                      status: 'PAID',
                                      paymentMethod: 'BANK_TRANSFER',
                                      paymentReference: '',
                                      notes: '',
                                    });
                                  }}
                                >
                                  <IndianRupee className="h-3.5 w-3.5" /> Process Pay
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'employees' && (
        <Card className="overflow-hidden">
          <CardHeader
            title="Employee-Wise Task & Payment Summary"
            subtitle="Track task progress, approved payables, and settled payouts per employee"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3 text-right">Assigned Tasks</th>
                  <th className="px-4 py-3 text-right">Pending Review</th>
                  <th className="px-4 py-3 text-right">Completed</th>
                  <th className="px-4 py-3 text-right">Approved / Payable</th>
                  <th className="px-4 py-3 text-right">Total Paid</th>
                  <th className="px-4 py-3 text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {overview.employeeSummaries.map((es) => (
                  <tr key={es.employeeId} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-sm text-[#252525] dark:text-white">{es.fullName}</p>
                      <p className="text-[11px] text-[#6B7280]">
                        <span className="font-mono text-[#DC2626]">{es.employeeCode}</span> · {es.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{es.assignedTaskCount}</td>
                    <td className="px-4 py-3 text-right font-semibold text-amber-600">{es.pendingReviewCount}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-600">{es.completedTaskCount}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#DC2626]">
                      {formatCurrency(es.approvedPendingAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-600">
                      {formatCurrency(es.paidAmount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="secondary" size="sm" onClick={() => setSelectedEmpHistory(es)}>
                        <Users className="h-3.5 w-3.5" /> View History
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'ledger' && (
        <Card className="overflow-hidden">
          <CardHeader
            title="Approved Employee Task Payment Ledger"
            subtitle="Complete payment authorization and payout audit history"
          />
          {overview.payments.length === 0 ? (
            <EmptyState
              title="No approved task payments yet"
              description="Approved employee task submissions with non-zero task amounts will appear here automatically."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Task</th>
                    <th className="px-4 py-3">Approved At</th>
                    <th className="px-4 py-3">Paid At</th>
                    <th className="px-4 py-3">Method & Reference</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                  {overview.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#252525] dark:text-white">{p.employeeName}</p>
                        <p className="text-[11px] font-mono text-[#DC2626]">{p.employeeCode}</p>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#252525] dark:text-gray-200">{p.taskTitle}</td>
                      <td className="px-4 py-3 text-[#6B7280]">{formatDateTime(p.approvedAt)}</td>
                      <td className="px-4 py-3 text-[#6B7280]">{p.paidAt ? formatDateTime(p.paidAt) : '—'}</td>
                      <td className="px-4 py-3 text-[#6B7280]">
                        {p.paymentMethod ? formatLabel(p.paymentMethod) : '—'}
                        {p.paymentReference ? ` · ${p.paymentReference}` : ''}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[#252525] dark:text-white">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={p.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Assign Paid Task Modal */}
      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title="Assign Task & Set Payment Amount"
        subtitle="Only the Owner can assign payable employee tasks and set amounts."
        maxWidth="max-w-xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            assignMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Task Title *</Label>
            <Input
              required
              placeholder="e.g., Website Homepage Development"
              value={assignForm.title}
              onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Assign Employee *</Label>
              <Select
                required
                value={assignForm.employeeId}
                onChange={(e) => setAssignForm({ ...assignForm, employeeId: e.target.value })}
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Task Payment Amount (₹) *</Label>
              <Input
                required
                type="number"
                min="0"
                step="0.01"
                placeholder="2000"
                value={assignForm.taskAmount}
                onChange={(e) => setAssignForm({ ...assignForm, taskAmount: e.target.value })}
              />
            </div>
            <div>
              <Label>Deadline</Label>
              <Input
                type="date"
                value={assignForm.dueDate}
                onChange={(e) => setAssignForm({ ...assignForm, dueDate: e.target.value })}
              />
            </div>
            <div>
              <Label>Priority</Label>
              <Select
                value={assignForm.priority}
                onChange={(e) => setAssignForm({ ...assignForm, priority: e.target.value as TaskPriority })}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {formatLabel(p)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label>Link to Project (Optional)</Label>
            <Select
              value={assignForm.projectId}
              onChange={(e) => setAssignForm({ ...assignForm, projectId: e.target.value })}
            >
              <option value="">Standalone Employee Task (No Project)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Task Description</Label>
            <Textarea
              placeholder="Describe the deliverable and scope of work..."
              value={assignForm.description}
              onChange={(e) => setAssignForm({ ...assignForm, description: e.target.value })}
            />
          </div>
          <div>
            <Label>Requirements & Acceptance Criteria</Label>
            <Textarea
              placeholder="List specific requirements for approval..."
              value={assignForm.requirements}
              onChange={(e) => setAssignForm({ ...assignForm, requirements: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={assignMutation.isPending}>
              Assign Task
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Employee Login Account Modal */}
      <Modal
        open={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title="Create Employee Account"
        subtitle="Creates an individual employee profile and isolated login credentials."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createEmpMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>First Name *</Label>
              <Input
                required
                value={empForm.firstName}
                onChange={(e) => setEmpForm({ ...empForm, firstName: e.target.value })}
              />
            </div>
            <div>
              <Label>Last Name *</Label>
              <Input
                required
                value={empForm.lastName}
                onChange={(e) => setEmpForm({ ...empForm, lastName: e.target.value })}
              />
            </div>
            <div>
              <Label>Login Email *</Label>
              <Input
                required
                type="email"
                value={empForm.email}
                onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
              />
            </div>
            <div>
              <Label>Password *</Label>
              <Input
                required
                type="password"
                minLength={6}
                placeholder="Initial password"
                value={empForm.initialPassword}
                onChange={(e) => setEmpForm({ ...empForm, initialPassword: e.target.value })}
              />
            </div>
            <div>
              <Label>Phone</Label>
              <Input
                value={empForm.phone}
                onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
              />
            </div>
            <div>
              <Label>Joining Date *</Label>
              <Input
                required
                type="date"
                value={empForm.joiningDate}
                onChange={(e) => setEmpForm({ ...empForm, joiningDate: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEmpModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createEmpMutation.isPending}>
              Create Employee Login
            </Button>
          </div>
        </form>
      </Modal>

      {/* Submission Review Modal */}
      <Modal
        open={Boolean(reviewTaskId)}
        onClose={() => setReviewTaskId(null)}
        title={reviewDetail?.task.title || 'Submission Review'}
        subtitle={
          reviewDetail
            ? `Amount: ${formatCurrency(reviewDetail.task.taskAmount ?? 0)} · Payment Status: ${formatLabel(reviewDetail.task.paymentStatus)}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {reviewDetail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={reviewDetail.task.status} />
              <StatusBadge value={reviewDetail.task.paymentStatus || 'NOT_SUBMITTED'} />
              <span className="text-xs text-[#6B7280]">
                Deadline: {formatDate(reviewDetail.task.dueDate)}
              </span>
            </div>

            {reviewDetail.task.description && (
              <div>
                <p className="text-xs font-semibold uppercase text-[#6B7280]">Task Description</p>
                <p className="mt-1 text-sm text-[#252525] dark:text-gray-200 whitespace-pre-line">
                  {reviewDetail.task.description}
                </p>
              </div>
            )}

            {reviewDetail.task.requirements && (
              <div className="rounded-lg bg-[#F9FAFB] p-3 text-xs dark:bg-[#16171B]">
                <p className="font-semibold uppercase text-[#6B7280]">Requirements</p>
                <p className="mt-1 text-[#252525] dark:text-gray-200 whitespace-pre-line">
                  {reviewDetail.task.requirements}
                </p>
              </div>
            )}

            <div className="rounded-lg border border-[#E5E7EB] p-3 dark:border-[#2E3038]">
              <p className="text-xs font-semibold uppercase text-[#6B7280]">Employee Submission</p>
              {reviewDetail.task.submittedAt ? (
                <p className="mt-1 text-xs text-[#6B7280]">
                  Submitted on {formatDateTime(reviewDetail.task.submittedAt)}
                </p>
              ) : (
                <p className="mt-1 text-xs text-[#6B7280]">Not submitted yet.</p>
              )}
              {reviewDetail.task.submissionNotes && (
                <p className="mt-2 text-sm text-[#252525] dark:text-white whitespace-pre-line">
                  {reviewDetail.task.submissionNotes}
                </p>
              )}

              {reviewDetail.attachments.length > 0 && (
                <div className="mt-3 border-t border-[#E5E7EB] pt-2.5 space-y-1.5 dark:border-[#2E3038]">
                  <p className="text-[11px] font-semibold uppercase text-[#6B7280]">Uploaded Work Deliverables</p>
                  {reviewDetail.attachments.map((att) => (
                    <div key={att.id} className="flex items-center justify-between text-xs">
                      <span>
                        {att.fileName} ({formatFileSize(att.fileSize)})
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          const blob = await taskService.downloadAttachment(reviewDetail.task.id, att.id);
                          triggerBlobDownload(blob, att.fileName);
                        }}
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {reviewDetail.task.paymentStatus !== 'PAID' && (
              <div className="space-y-3 border-t border-[#E5E7EB] pt-3 dark:border-[#2E3038]">
                <div>
                  <Label>Owner Review Comment / Revision Feedback</Label>
                  <Textarea
                    placeholder="Optional feedback or requested changes..."
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  {(reviewDetail.task.paymentStatus === 'SUBMITTED' ||
                    reviewDetail.task.paymentStatus === 'UNDER_REVIEW') && (
                    <>
                      {reviewDetail.task.paymentStatus === 'SUBMITTED' && (
                        <Button
                          variant="secondary"
                          loading={reviewMutation.isPending}
                          onClick={() =>
                            reviewMutation.mutate({
                              id: reviewDetail.task.id,
                              action: 'UNDER_REVIEW',
                              comment: reviewComment,
                            })
                          }
                        >
                          Mark Under Review
                        </Button>
                      )}
                      <Button
                        variant="danger"
                        loading={reviewMutation.isPending}
                        onClick={() =>
                          reviewMutation.mutate({
                            id: reviewDetail.task.id,
                            action: 'REVISION_REQUIRED',
                            comment: reviewComment,
                          })
                        }
                      >
                        <RotateCcw className="h-4 w-4" /> Request Revision
                      </Button>
                      <Button
                        loading={reviewMutation.isPending}
                        onClick={() =>
                          reviewMutation.mutate({
                            id: reviewDetail.task.id,
                            action: 'APPROVE',
                            comment: reviewComment,
                          })
                        }
                      >
                        <CheckCircle2 className="h-4 w-4" /> Approve Task & Payment
                      </Button>
                    </>
                  )}
                  {(reviewDetail.task.taskAmount || 0) > 0 &&
                    (reviewDetail.task.paymentStatus === 'APPROVED' ||
                      reviewDetail.task.paymentStatus === 'PAYMENT_PENDING') && (
                      <Button
                        onClick={() => {
                          setPayModalTask(reviewDetail.task);
                          setReviewTaskId(null);
                        }}
                      >
                        <IndianRupee className="h-4 w-4" /> Process Employee Payment
                      </Button>
                    )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <LoadingState label="Loading submission details..." />
        )}
      </Modal>

      {/* Process Payment Modal */}
      <Modal
        open={Boolean(payModalTask)}
        onClose={() => setPayModalTask(null)}
        title="Approve & Settle Task Payment"
        subtitle={
          payModalTask
            ? `${payModalTask.title} · Payable Amount: ${formatCurrency(payModalTask.taskAmount ?? 0)}`
            : ''
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            paymentStatusMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Payment Action *</Label>
              <Select
                value={payForm.status}
                onChange={(e) =>
                  setPayForm({ ...payForm, status: e.target.value as 'PAYMENT_PENDING' | 'PAID' })
                }
              >
                <option value="PAYMENT_PENDING">Mark as Payment Pending</option>
                <option value="PAID">Mark as Paid</option>
              </Select>
            </div>
            <div>
              <Label>Payment Method</Label>
              <Select
                value={payForm.paymentMethod}
                onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
              >
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CHEQUE">Cheque</option>
              </Select>
            </div>
          </div>
          <div>
            <Label>Transaction Reference / UTR</Label>
            <Input
              placeholder="Optional reference number"
              value={payForm.paymentReference}
              onChange={(e) => setPayForm({ ...payForm, paymentReference: e.target.value })}
            />
          </div>
          <div>
            <Label>Payout Notes</Label>
            <Textarea
              placeholder="Payment notes for employee record..."
              value={payForm.notes}
              onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayModalTask(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={paymentStatusMutation.isPending}>
              Update Payment Status
            </Button>
          </div>
        </form>
      </Modal>

      {/* Employee Task & Payment History Modal */}
      <Modal
        open={Boolean(selectedEmpHistory)}
        onClose={() => setSelectedEmpHistory(null)}
        title={selectedEmpHistory ? `${selectedEmpHistory.fullName} — Task & Payment History` : 'History'}
        subtitle={
          selectedEmpHistory
            ? `${selectedEmpHistory.employeeCode} · Approved Payable: ${formatCurrency(
                selectedEmpHistory.approvedPendingAmount
              )} · Paid: ${formatCurrency(selectedEmpHistory.paidAmount)}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {selectedEmpHistory && (
          <div className="space-y-5">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280] mb-2">
                Assigned & Completed Tasks ({selectedEmpHistory.tasks.length})
              </h4>
              {selectedEmpHistory.tasks.length === 0 ? (
                <p className="text-xs text-[#6B7280]">No tasks assigned to this employee.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] dark:border-[#2E3038]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F9FAFB] font-semibold text-[#6B7280] dark:bg-[#16171B]">
                      <tr>
                        <th className="px-3 py-2">Task</th>
                        <th className="px-3 py-2">Deadline</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Payment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                      {selectedEmpHistory.tasks.map((t) => (
                        <tr key={t.id}>
                          <td className="px-3 py-2 font-medium">{t.title}</td>
                          <td className="px-3 py-2 text-[#6B7280]">{formatDate(t.dueDate)}</td>
                          <td className="px-3 py-2 text-right font-semibold">{formatCurrency(t.taskAmount ?? 0)}</td>
                          <td className="px-3 py-2"><StatusBadge value={t.status} /></td>
                          <td className="px-3 py-2"><StatusBadge value={t.paymentStatus || 'NOT_SUBMITTED'} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280] mb-2">
                Approved Payment Records ({selectedEmpHistory.payments.length})
              </h4>
              {selectedEmpHistory.payments.length === 0 ? (
                <p className="text-xs text-[#6B7280]">No approved payments yet.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] dark:border-[#2E3038]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F9FAFB] font-semibold text-[#6B7280] dark:bg-[#16171B]">
                      <tr>
                        <th className="px-3 py-2">Task</th>
                        <th className="px-3 py-2">Approved</th>
                        <th className="px-3 py-2">Paid</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                      {selectedEmpHistory.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2 font-medium">{p.taskTitle}</td>
                          <td className="px-3 py-2 text-[#6B7280]">{formatDateTime(p.approvedAt)}</td>
                          <td className="px-3 py-2 text-[#6B7280]">{p.paidAt ? formatDateTime(p.paidAt) : '—'}</td>
                          <td className="px-3 py-2 text-right font-bold">{formatCurrency(p.amount)}</td>
                          <td className="px-3 py-2"><StatusBadge value={p.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

