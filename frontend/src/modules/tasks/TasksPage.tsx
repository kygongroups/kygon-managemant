import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, LayoutGrid, Table as TableIcon, CalendarDays, Paperclip, Send, Download, IndianRupee } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { taskService } from '@/services/taskService';
import { projectService } from '@/services/projectService';
import { employeeService } from '@/services/employeeService';
import { EmployeeDashboardPage } from '@/pages/employee/EmployeeDashboardPage';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Label,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatCurrency, formatDate, formatDateTime, formatFileSize, formatLabel, getErrorMessage, triggerBlobDownload } from '@/utils/format';
import type { Task, TaskPriority, TaskStatus } from '@/types';

const TASK_STATUSES: TaskStatus[] = ['TODO', 'ASSIGNED', 'IN_PROGRESS', 'UNDER_REVIEW', 'REVISION_REQUIRED', 'COMPLETED', 'BLOCKED'];
const TASK_PRIORITIES: TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export const TasksPage: React.FC = () => {
  const { hasRole } = useAuth();
  if (hasRole('EMPLOYEE') && !hasRole('SUPER_ADMIN', 'MANAGER')) {
    return <EmployeeDashboardPage />;
  }
  return <AdminManagerTasksView />;
};

const AdminManagerTasksView: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isOwner = hasRole('SUPER_ADMIN');
  const canCreateOrEdit = hasRole('SUPER_ADMIN', 'MANAGER');

  const [view, setView] = useState<'kanban' | 'table' | 'calendar'>('kanban');
  const [search, setSearch] = useState('');
  const [projectIdFilter, setProjectIdFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [createModal, setCreateModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    projectId: '',
    title: '',
    description: '',
    requirements: '',
    status: 'TODO' as TaskStatus,
    priority: 'MEDIUM' as TaskPriority,
    dueDate: '',
    estimatedHours: '',
    taskAmount: '',
    assigneeIds: [] as string[],
  });

  const { data: tasks = [], isLoading, error, refetch } = useQuery({
    queryKey: ['tasks', projectIdFilter, statusFilter, priorityFilter, overdueOnly, search],
    queryFn: () =>
      taskService.list({
        projectId: projectIdFilter || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        overdueOnly: overdueOnly || undefined,
        search: search || undefined,
      }),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-for-tasks'],
    queryFn: () => projectService.list({ archived: false }),
    enabled: canCreateOrEdit,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees-compact'],
    queryFn: employeeService.listCompact,
    enabled: canCreateOrEdit,
  });

  const { data: taskDetail } = useQuery({
    queryKey: ['task-detail', detailTaskId],
    queryFn: () => taskService.getById(detailTaskId!),
    enabled: Boolean(detailTaskId),
  });

  const saveTaskMutation = useMutation({
    mutationFn: () => {
      const payload = {
        projectId: form.projectId || undefined,
        title: form.title,
        description: form.description || undefined,
        requirements: form.requirements || undefined,
        status: form.status,
        priority: form.priority,
        dueDate: form.dueDate || undefined,
        estimatedHours: form.estimatedHours ? Number(form.estimatedHours) : undefined,
        taskAmount: isOwner && form.taskAmount !== '' ? Number(form.taskAmount) : undefined,
        assigneeIds: form.assigneeIds,
      };
      return editingTask ? taskService.update(editingTask.id, payload) : taskService.create(payload);
    },
    onSuccess: () => {
      showToast(editingTask ? 'Task updated' : 'Task created', 'success');
      setCreateModal(false);
      setEditingTask(null);
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => taskService.updateStatus(id, status),
    onSuccess: () => {
      showToast('Task status updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      if (detailTaskId) queryClient.invalidateQueries({ queryKey: ['task-detail', detailTaskId] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const commentMutation = useMutation({
    mutationFn: () => taskService.addComment(detailTaskId!, commentText),
    onSuccess: () => {
      setCommentText('');
      queryClient.invalidateQueries({ queryKey: ['task-detail', detailTaskId] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const attachMutation = useMutation({
    mutationFn: () => taskService.uploadAttachment(detailTaskId!, attachmentFile!),
    onSuccess: () => {
      setAttachmentFile(null);
      showToast('Attachment uploaded', 'success');
      queryClient.invalidateQueries({ queryKey: ['task-detail', detailTaskId] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const submitWorkMutation = useMutation({
    mutationFn: (id: string) => taskService.submitWork(id, {}),
    onSuccess: () => {
      showToast('Task submitted for Owner approval & payment', 'success');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (detailTaskId) queryClient.invalidateQueries({ queryKey: ['task-detail', detailTaskId] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const openCreate = () => {
    setEditingTask(null);
    setForm({
      projectId: isOwner ? '' : projects[0]?.id || '',
      title: '',
      description: '',
      requirements: '',
      status: isOwner ? 'ASSIGNED' : 'TODO',
      priority: 'MEDIUM',
      dueDate: '',
      estimatedHours: '',
      taskAmount: '',
      assigneeIds: [],
    });
    setCreateModal(true);
  };

  const openEdit = (t: Task) => {
    setEditingTask(t);
    setForm({
      projectId: t.projectId || '',
      title: t.title,
      description: t.description || '',
      requirements: t.requirements || '',
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate || '',
      estimatedHours: t.estimatedHours != null ? String(t.estimatedHours) : '',
      taskAmount: t.taskAmount != null ? String(t.taskAmount) : '',
      assigneeIds: t.assignees.map((a) => a.employeeId),
    });
    setCreateModal(true);
  };

  const toggleAssignee = (empId: string) => {
    setForm((prev) => ({
      ...prev,
      assigneeIds: prev.assigneeIds.includes(empId)
        ? prev.assigneeIds.filter((id) => id !== empId)
        : [...prev.assigneeIds, empId],
    }));
  };

  // Group tasks by dueDate for Calendar view
  const tasksByDate = tasks.reduce<Record<string, Task[]>>((acc, t) => {
    const key = t.dueDate || 'Unscheduled';
    acc[key] = acc[key] || [];
    acc[key].push(t);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader
        title="Task Management"
        subtitle="Kanban, table, and deadline calendar views across active projects."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-0.5 dark:border-[#2E3038] dark:bg-[#1D1E22]">
              <button
                onClick={() => setView('kanban')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  view === 'kanban' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Kanban
              </button>
              <button
                onClick={() => setView('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  view === 'table' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'
                }`}
              >
                <TableIcon className="h-3.5 w-3.5" /> Table
              </button>
              <button
                onClick={() => setView('calendar')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  view === 'calendar' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" /> Calendar
              </button>
            </div>
            {isOwner && (
              <Link to="/task-payments">
                <Button variant="secondary">
                  <IndianRupee className="h-4 w-4" /> Task Payments & Reviews
                </Button>
              </Link>
            )}
            {canCreateOrEdit && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Create Task
              </Button>
            )}
          </div>
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
            <Input placeholder="Search tasks..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={projectIdFilter} onChange={(e) => setProjectIdFilter(e.target.value)}>
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>{formatLabel(s)}</option>
            ))}
          </Select>
          <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
            <option value="">All Priorities</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>{formatLabel(p)}</option>
            ))}
          </Select>
          <label className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs font-medium dark:border-[#343742]">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
              className="accent-[#DC2626]"
            />
            Overdue Only
          </label>
        </div>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading tasks..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No tasks found"
          description="Create a task or adjust your current status/priority filters."
          action={canCreateOrEdit ? <Button onClick={openCreate}><Plus className="h-4 w-4" /> Create Task</Button> : undefined}
        />
      ) : view === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {TASK_STATUSES.map((colStatus) => {
            const colTasks = tasks.filter((t) => t.status === colStatus);
            return (
              <div key={colStatus} className="rounded-xl border border-[#E5E7EB] bg-[#F3F4F6]/70 p-3 dark:border-[#2E3038] dark:bg-[#16171B]">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#252525] dark:text-gray-200">
                    {formatLabel(colStatus)}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#DC2626] border border-[#E5E7EB]">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-sm dark:border-[#2E3038] dark:bg-[#1D1E22]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#DC2626]">{t.projectCode || 'DIRECT'}</span>
                        <StatusBadge value={t.priority} />
                      </div>
                      <button
                        onClick={() => setDetailTaskId(t.id)}
                        className="mt-1.5 text-left text-sm font-semibold text-[#252525] hover:text-[#DC2626] dark:text-white"
                      >
                        {t.title}
                      </button>
                      <p className="mt-1 text-xs text-[#6B7280]">
                        {t.assignees.map((a) => a.fullName).join(', ') || 'Unassigned'}
                      </p>
                      {(t.taskAmount ?? 0) > 0 && (
                        <div className="mt-1.5 flex items-center justify-between text-[11px]">
                          <span className="font-bold text-[#252525] dark:text-white">{formatCurrency(t.taskAmount ?? 0)}</span>
                          {t.paymentStatus && <StatusBadge value={t.paymentStatus} />}
                        </div>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#2E3038]">
                        <span className={`text-[11px] ${t.overdue ? 'font-bold text-[#991B1B]' : 'text-[#6B7280]'}`}>
                          {t.dueDate ? formatDate(t.dueDate) : 'No due date'}
                        </span>
                        <Select
                          value={t.status}
                          onChange={(e) => statusMutation.mutate({ id: t.id, status: e.target.value })}
                          className="h-7 w-28 text-[11px] px-1.5"
                        >
                          {TASK_STATUSES.map((s) => (
                            <option key={s} value={s}>{formatLabel(s)}</option>
                          ))}
                        </Select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : view === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Assignees</th>
                  {isOwner && <th className="px-4 py-3">Amount & Pay</th>}
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setDetailTaskId(t.id)}
                        className="font-semibold text-[#252525] hover:text-[#DC2626] dark:text-white text-left"
                      >
                        {t.title}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{t.projectCode ? `${t.projectCode} — ${t.projectName}` : 'Standalone'}</td>
                    <td className="px-4 py-3 text-xs">{t.assignees.map((a) => a.fullName).join(', ') || '—'}</td>
                    {isOwner && (
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-[#252525] dark:text-white">{formatCurrency(t.taskAmount ?? 0)}</div>
                        <div className="mt-0.5"><StatusBadge value={t.paymentStatus || 'NOT_SUBMITTED'} /></div>
                      </td>
                    )}
                    <td className="px-4 py-3"><StatusBadge value={t.priority} /></td>
                    <td className={`px-4 py-3 text-xs ${t.overdue ? 'font-bold text-[#991B1B]' : 'text-[#6B7280]'}`}>
                      {formatDate(t.dueDate)} {t.overdue && '(Overdue)'}
                    </td>
                    <td className="px-4 py-3">
                      <Select
                        value={t.status}
                        onChange={(e) => statusMutation.mutate({ id: t.id, status: e.target.value })}
                        className="h-8 w-36 text-xs"
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s} value={s}>{formatLabel(s)}</option>
                        ))}
                      </Select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => setDetailTaskId(t.id)}>Details</Button>
                        {canCreateOrEdit && (isOwner || Boolean(t.projectId)) && (
                          <Button variant="secondary" size="sm" onClick={() => openEdit(t)}>Edit</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Object.entries(tasksByDate)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([dateKey, items]) => (
              <Card key={dateKey} className="p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#DC2626] border-b border-[#E5E7EB] pb-2 mb-3 dark:border-[#2E3038]">
                  {dateKey === 'Unscheduled' ? 'No Due Date' : formatDate(dateKey)}
                </p>
                <div className="space-y-2">
                  {items.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setDetailTaskId(t.id)}
                      className="w-full text-left rounded-lg border border-[#E5E7EB] p-2.5 hover:border-[#DC2626] dark:border-[#2E3038]"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-xs font-semibold text-[#252525] dark:text-white truncate">{t.title}</span>
                        <StatusBadge value={t.status} />
                      </div>
                      <p className="text-[11px] text-[#6B7280] mt-1">{t.projectName}</p>
                    </button>
                  ))}
                </div>
              </Card>
            ))}
        </div>
      )}

      {/* Create/Edit Task Modal */}
      <Modal
        open={createModal}
        onClose={() => setCreateModal(false)}
        title={editingTask ? 'Edit Task' : 'Create Task'}
        maxWidth="max-w-xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveTaskMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>{isOwner ? 'Project (Optional)' : 'Project *'}</Label>
            <Select required={!isOwner} disabled={Boolean(editingTask)} value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
              <option value="">{isOwner ? 'Standalone Employee Task' : 'Select project'}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Task Title *</Label>
            <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Priority</Label>
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}>
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>{formatLabel(p)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>{formatLabel(s)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Due Date</Label>
              <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </div>
            <div>
              <Label>Estimated Hours</Label>
              <Input type="number" step="0.5" value={form.estimatedHours} onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })} />
            </div>
            {isOwner && (
              <div className="col-span-2">
                <Label>Task Payment Amount (₹)</Label>
                <Input type="number" min="0" step="0.01" placeholder="2000" value={form.taskAmount} onChange={(e) => setForm({ ...form, taskAmount: e.target.value })} />
              </div>
            )}
          </div>
          <div>
            <Label>Description</Label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <Label>Requirements</Label>
            <Textarea value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} />
          </div>
          <div>
            <Label>Assignees</Label>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto rounded-lg border border-[#E5E7EB] p-3 dark:border-[#343742]">
              {employees.map((e) => (
                <label key={e.id} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={form.assigneeIds.includes(e.id)}
                    onChange={() => toggleAssignee(e.id)}
                    className="accent-[#DC2626]"
                  />
                  <span className="truncate">{e.fullName}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateModal(false)}>Cancel</Button>
            <Button type="submit" loading={saveTaskMutation.isPending}>
              {editingTask ? 'Save Changes' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Task Detail Modal */}
      <Modal
        open={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        title={taskDetail?.task.title || 'Task Details'}
        subtitle={
          taskDetail
            ? `${
                taskDetail.task.projectCode
                  ? `${taskDetail.task.projectCode} · ${taskDetail.task.projectName}`
                  : 'Standalone Employee Task'
              }${(taskDetail.task.taskAmount ?? 0) > 0 ? ` · Payment: ${formatCurrency(taskDetail.task.taskAmount ?? 0)}` : ''}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {taskDetail ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge value={taskDetail.task.status} />
                <StatusBadge value={taskDetail.task.priority} />
                {taskDetail.task.paymentStatus && (
                  <StatusBadge value={taskDetail.task.paymentStatus} />
                )}
              </div>
              <div className="flex items-center gap-2">
                {!isOwner &&
                  taskDetail.task.taskAmount != null &&
                  !['APPROVED', 'PAYMENT_PENDING', 'PAID'].includes(taskDetail.task.paymentStatus || '') && (
                    <Button
                      size="sm"
                      loading={submitWorkMutation.isPending}
                      onClick={() => submitWorkMutation.mutate(taskDetail.task.id)}
                    >
                      Submit Completed Work
                    </Button>
                  )}
                <Select
                  value={taskDetail.task.status}
                  onChange={(e) => statusMutation.mutate({ id: taskDetail.task.id, status: e.target.value })}
                  className="w-44"
                >
                  {TASK_STATUSES.map((s) => (
                    <option key={s} value={s}>{formatLabel(s)}</option>
                  ))}
                </Select>
              </div>
            </div>

            <p className="text-sm text-[#252525] dark:text-gray-200 whitespace-pre-line">
              {taskDetail.task.description || 'No description provided.'}
            </p>
            {taskDetail.task.requirements && (
              <div className="rounded-lg bg-[#F9FAFB] p-3 text-xs dark:bg-[#16171B]">
                <p className="font-semibold uppercase text-[#6B7280]">Requirements</p>
                <p className="mt-1 whitespace-pre-line">{taskDetail.task.requirements}</p>
              </div>
            )}

            {/* Attachments */}
            <div className="border-t border-[#E5E7EB] pt-4 dark:border-[#2E3038]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280] mb-2">Attachments</h4>
              <div className="flex gap-2 mb-3">
                <Input type="file" onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)} />
                <Button
                  size="sm"
                  disabled={!attachmentFile}
                  loading={attachMutation.isPending}
                  onClick={() => attachMutation.mutate()}
                >
                  <Paperclip className="h-4 w-4" /> Attach
                </Button>
              </div>
              {taskDetail.attachments.map((att) => (
                <div key={att.id} className="flex items-center justify-between py-1.5 text-xs">
                  <span>{att.fileName} ({formatFileSize(att.fileSize)})</span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const blob = await taskService.downloadAttachment(taskDetail.task.id, att.id);
                      triggerBlobDownload(blob, att.fileName);
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            {/* Comments */}
            <div className="border-t border-[#E5E7EB] pt-4 dark:border-[#2E3038]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280] mb-2">Comments</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (commentText.trim()) commentMutation.mutate();
                }}
                className="flex gap-2 mb-3"
              >
                <Input
                  placeholder="Write a comment..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <Button type="submit" size="sm" loading={commentMutation.isPending}>
                  <Send className="h-4 w-4" />
                </Button>
              </form>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {taskDetail.comments.map((c) => (
                  <div key={c.id} className="rounded-lg bg-[#F9FAFB] p-2.5 text-xs dark:bg-[#16171B]">
                    <div className="flex justify-between font-semibold">
                      <span className="text-[#DC2626]">{c.authorName}</span>
                      <span className="text-[#6B7280]">{formatDateTime(c.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-[#252525] dark:text-gray-200">{c.content}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* History */}
            <div className="border-t border-[#E5E7EB] pt-4 dark:border-[#2E3038]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280] mb-2">Activity History</h4>
              <div className="space-y-1.5 max-h-32 overflow-y-auto text-xs text-[#6B7280]">
                {taskDetail.history.map((h) => (
                  <p key={h.id}>
                    <span className="font-semibold text-[#252525] dark:text-gray-200">{h.changedByName}</span> changed{' '}
                    <span className="font-medium">{h.fieldName}</span>{' '}
                    {h.oldValue ? `from ${h.oldValue} ` : ''}to <span className="text-[#DC2626] font-medium">{h.newValue}</span>{' '}
                    · {formatDateTime(h.changedAt)}
                  </p>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <LoadingState label="Loading task..." />
        )}
      </Modal>
    </div>
  );
};

