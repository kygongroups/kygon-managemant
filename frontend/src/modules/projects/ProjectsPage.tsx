import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, LayoutGrid, List, CalendarRange, Archive, Eye, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { projectService } from '@/services/projectService';
import { clientService } from '@/services/clientService';
import { departmentService } from '@/services/departmentService';
import { employeeService } from '@/services/employeeService';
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
import { formatCurrency, formatDate, formatLabel, getErrorMessage } from '@/utils/format';
import type { Project, ProjectStatus } from '@/types';

const STATUSES: ProjectStatus[] = ['PLANNING', 'IN_PROGRESS', 'ON_HOLD', 'UNDER_REVIEW', 'COMPLETED', 'CANCELLED'];

export const ProjectsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = hasRole('SUPER_ADMIN');
  const canManage = hasRole('SUPER_ADMIN', 'MANAGER');
  const isClient = hasRole('CLIENT');

  const [view, setView] = useState<'list' | 'kanban' | 'timeline'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);

  const [form, setForm] = useState({
    code: '',
    name: '',
    description: '',
    clientId: '',
    departmentId: '',
    projectManagerId: '',
    status: 'PLANNING' as ProjectStatus,
    budget: '0',
    progressPercent: '0',
    startDate: '',
    deadline: '',
    memberIds: [] as string[],
  });

  const { data: projects = [], isLoading, error, refetch } = useQuery({
    queryKey: ['projects', search, statusFilter, showArchived],
    queryFn: () =>
      projectService.list({
        search: search || undefined,
        status: statusFilter || undefined,
        archived: showArchived,
      }),
  });

  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientService.list(),
    enabled: canManage,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: departmentService.list,
    enabled: canManage,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees-compact'],
    queryFn: employeeService.listCompact,
    enabled: canManage,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: form.code || undefined,
        name: form.name,
        description: form.description || undefined,
        clientId: form.clientId || undefined,
        departmentId: form.departmentId || undefined,
        projectManagerId: form.projectManagerId || undefined,
        status: form.status,
        budget: isAdmin ? Number(form.budget || 0) : undefined,
        progressPercent: Number(form.progressPercent || 0),
        startDate: form.startDate || undefined,
        deadline: form.deadline || undefined,
        memberIds: form.memberIds,
      };
      return editing ? projectService.update(editing.id, payload) : projectService.create(payload);
    },
    onSuccess: () => {
      showToast(editing ? 'Project updated' : 'Project created', 'success');
      setModalOpen(false);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) => projectService.setArchived(id, archived),
    onSuccess: () => {
      showToast('Project archive status updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => projectService.delete(id),
    onSuccess: () => {
      showToast('Project deleted', 'success');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const handleDelete = (p: Project) => {
    if (window.confirm(`Delete project "${p.name}" (${p.code})?`)) {
      deleteMutation.mutate(p.id);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      description: '',
      clientId: '',
      departmentId: '',
      projectManagerId: '',
      status: 'PLANNING',
      budget: '0',
      progressPercent: '0',
      startDate: new Date().toISOString().slice(0, 10),
      deadline: '',
      memberIds: [],
    });
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setForm({
      code: p.code,
      name: p.name,
      description: p.description || '',
      clientId: p.clientId || '',
      departmentId: p.departmentId || '',
      projectManagerId: p.projectManagerId || '',
      status: p.status,
      budget: String(p.budget ?? 0),
      progressPercent: String(p.progressPercent ?? 0),
      startDate: p.startDate || '',
      deadline: p.deadline || '',
      memberIds: [],
    });
    setModalOpen(true);
  };

  const toggleMemberSelection = (empId: string) => {
    setForm((prev) => ({
      ...prev,
      memberIds: prev.memberIds.includes(empId)
        ? prev.memberIds.filter((id) => id !== empId)
        : [...prev.memberIds, empId],
    }));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        subtitle={
          isAdmin
            ? 'Manage client engagements, milestones, budgets, and delivery progress.'
            : 'View client projects, milestones, timelines, and delivery progress.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-0.5 dark:border-[#2E3038] dark:bg-[#1D1E22]">
              <button
                onClick={() => setView('list')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  view === 'list' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'
                }`}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
              <button
                onClick={() => setView('kanban')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  view === 'kanban' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Kanban
              </button>
              <button
                onClick={() => setView('timeline')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  view === 'timeline' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" /> Timeline
              </button>
            </div>
            {canManage && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> New Project
              </Button>
            )}
          </div>
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
            <Input
              placeholder="Search projects by name or code..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{formatLabel(s)}</option>
            ))}
          </Select>
          <label className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs font-medium text-[#252525] dark:border-[#343742] dark:text-gray-200">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-[#DC2626]"
            />
            Show Archived
          </label>
        </div>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading projects..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No projects matched"
          description="No projects match your current filters."
          action={canManage ? <Button onClick={openCreate}><Plus className="h-4 w-4" /> Create Project</Button> : undefined}
        />
      ) : view === 'list' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Client & Dept</th>
                  <th className="px-4 py-3">Manager</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Deadline</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {projects.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-[#DC2626]">{p.code}</span>
                      <Link to={`/projects/${p.id}`} className="block font-semibold text-[#252525] hover:text-[#DC2626] dark:text-white">
                        {p.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-[#252525] dark:text-gray-200">{p.clientName || 'Internal'}</p>
                      <p className="text-[#6B7280]">{p.departmentName || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{p.projectManagerName || 'Unassigned'}</td>
                    <td className="px-4 py-3 w-40">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-[#F3F4F6] dark:bg-gray-800 overflow-hidden">
                          <div className="h-full bg-[#DC2626]" style={{ width: `${p.progressPercent}%` }} />
                        </div>
                        <span className="text-xs font-semibold">{p.progressPercent}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{formatDate(p.deadline)}</td>
                    <td className="px-4 py-3"><StatusBadge value={p.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <Link to={`/projects/${p.id}`}>
                          <Button variant="ghost" size="sm" title="Open project"><Eye className="h-4 w-4" /></Button>
                        </Link>
                        {canManage && (
                          <>
                            <Button variant="secondary" size="sm" onClick={() => openEdit(p)}>Edit</Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title={p.archived ? 'Restore' : 'Archive'}
                              onClick={() => archiveMutation.mutate({ id: p.id, archived: !p.archived })}
                            >
                              <Archive className="h-4 w-4 text-[#6B7280]" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Delete project"
                              onClick={() => handleDelete(p)}
                              disabled={deleteMutation.isPending}
                            >
                              <Trash2 className="h-4 w-4 text-[#DC2626]" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : view === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-6">
          {STATUSES.map((colStatus) => {
            const colProjects = projects.filter((p) => p.status === colStatus);
            return (
              <div key={colStatus} className="rounded-xl border border-[#E5E7EB] bg-[#F3F4F6]/70 p-3 dark:border-[#2E3038] dark:bg-[#16171B]">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#252525] dark:text-gray-200">
                    {formatLabel(colStatus)}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#DC2626] border border-[#E5E7EB]">
                    {colProjects.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colProjects.map((p) => (
                    <Link key={p.id} to={`/projects/${p.id}`} className="block rounded-lg border border-[#E5E7EB] bg-white p-3 hover:border-[#DC2626] transition-colors dark:border-[#2E3038] dark:bg-[#1D1E22]">
                      <p className="text-[11px] font-semibold text-[#DC2626]">{p.code}</p>
                      <p className="mt-0.5 text-sm font-semibold text-[#252525] dark:text-white">{p.name}</p>
                      <p className="mt-1 text-xs text-[#6B7280]">{p.clientName || 'Internal'}</p>
                      <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#6B7280]">
                        <span>{p.progressPercent}%</span>
                        <span>{formatDate(p.deadline)}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#252525] dark:text-white">Delivery Timeline</h3>
          <div className="space-y-3">
            {projects.map((p) => (
              <div key={p.id} className="rounded-lg border border-[#E5E7EB] p-4 dark:border-[#2E3038]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Link to={`/projects/${p.id}`} className="text-sm font-bold text-[#252525] hover:text-[#DC2626] dark:text-white">
                      {p.code} — {p.name}
                    </Link>
                    <p className="text-xs text-[#6B7280]">
                      {formatDate(p.startDate)} → {formatDate(p.deadline)}
                      {isAdmin && p.budget !== undefined ? ` · Budget ${formatCurrency(p.budget)}` : ''}
                    </p>
                  </div>
                  <StatusBadge value={p.status} />
                </div>
                <div className="mt-3 h-2.5 w-full rounded-full bg-[#F3F4F6] dark:bg-gray-800 overflow-hidden">
                  <div className="h-full rounded-full bg-[#DC2626]" style={{ width: `${p.progressPercent}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.code}` : 'Create New Project'}
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Project Name *</Label>
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label>Code (auto if blank)</Label>
              <Input disabled={Boolean(editing)} placeholder="PRJ-102" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </div>
            <div>
              <Label>Client</Label>
              <Select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
                <option value="">Internal Project</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Department</Label>
              <Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Project Manager</Label>
              <Select value={form.projectManagerId} onChange={(e) => setForm({ ...form, projectManagerId: e.target.value })}>
                <option value="">Select manager</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{formatLabel(s)}</option>
                ))}
              </Select>
            </div>
            {isAdmin && (
              <div>
                <Label>Budget</Label>
                <Input type="number" step="0.01" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
              </div>
            )}
            <div>
              <Label>Progress %</Label>
              <Input type="number" min="0" max="100" value={form.progressPercent} onChange={(e) => setForm({ ...form, progressPercent: e.target.value })} />
            </div>
            <div>
              <Label>Start Date</Label>
              <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </div>
            <div>
              <Label>Deadline</Label>
              <Input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
            </div>
          </div>

          <div>
            <Label>Description</Label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          {!editing && employees.length > 0 && (
            <div>
              <Label>Initial Team Members</Label>
              <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto rounded-lg border border-[#E5E7EB] p-3 dark:border-[#343742]">
                {employees.map((e) => (
                  <label key={e.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={form.memberIds.includes(e.id)}
                      onChange={() => toggleMemberSelection(e.id)}
                      className="accent-[#DC2626]"
                    />
                    <span className="truncate">{e.fullName}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saveMutation.isPending}>
              {editing ? 'Save Changes' : 'Create Project'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

