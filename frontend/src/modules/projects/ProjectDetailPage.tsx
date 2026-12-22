import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Plus, Send, Trash2, UserPlus } from 'lucide-react';
import { projectService } from '@/services/projectService';
import { employeeService } from '@/services/employeeService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Button, Card, CardHeader, ErrorState, Input, Label, LoadingState, Modal, PageHeader, Select, Textarea } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatCurrency, formatDate, formatDateTime, getErrorMessage } from '@/utils/format';

export const ProjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = hasRole('SUPER_ADMIN');
  const canManage = hasRole('SUPER_ADMIN', 'MANAGER');
  const canComment = hasRole('SUPER_ADMIN', 'MANAGER', 'CLIENT');
  const isClient = hasRole('CLIENT');

  const [commentText, setCommentText] = useState('');
  const [milestoneModal, setMilestoneModal] = useState(false);
  const [milestoneForm, setMilestoneForm] = useState({ title: '', description: '', dueDate: '' });
  const [selectedEmpId, setSelectedEmpId] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectService.getById(id!),
    enabled: Boolean(id),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees-compact'],
    queryFn: employeeService.listCompact,
    enabled: !isClient && canManage,
  });

  const addCommentMutation = useMutation({
    mutationFn: () => projectService.addComment(id!, commentText),
    onSuccess: () => {
      setCommentText('');
      showToast('Message posted', 'success');
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const createMilestoneMutation = useMutation({
    mutationFn: () => projectService.createMilestone(id!, milestoneForm),
    onSuccess: () => {
      setMilestoneModal(false);
      setMilestoneForm({ title: '', description: '', dueDate: '' });
      showToast('Milestone added', 'success');
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const toggleMilestoneMutation = useMutation({
    mutationFn: ({ milestoneId, status }: { milestoneId: string; status: string }) =>
      projectService.updateMilestoneStatus(id!, milestoneId, status),
    onSuccess: () => {
      showToast('Milestone updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const addMemberMutation = useMutation({
    mutationFn: () => projectService.addMember(id!, selectedEmpId),
    onSuccess: () => {
      setSelectedEmpId('');
      showToast('Member added to project', 'success');
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (empId: string) => projectService.removeMember(id!, empId),
    onSuccess: () => {
      showToast('Member removed', 'success');
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState label="Loading project workspace..." />;
  if (error || !data) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;

  const { project, members, milestones, comments } = data;

  return (
    <div className="space-y-6">
      <Link to="/projects" className="inline-block">
        <Button variant="secondary" size="sm">
          <ArrowLeft className="h-4 w-4" /> Back to Projects
        </Button>
      </Link>

      <PageHeader
        title={`${project.code} — ${project.name}`}
        subtitle={`${project.clientName || 'Internal'} · PM: ${project.projectManagerName || 'Unassigned'} · Deadline: ${formatDate(project.deadline)}`}
        actions={<StatusBadge value={project.status} />}
      />

      <div className={`grid grid-cols-1 gap-4 ${isAdmin ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
        <Card className="p-4">
          <p className="text-xs text-[#6B7280]">Progress</p>
          <p className="mt-1 text-2xl font-bold text-[#DC2626]">{project.progressPercent}%</p>
          <div className="mt-2 h-2 rounded-full bg-[#F3F4F6] overflow-hidden">
            <div className="h-full bg-[#DC2626]" style={{ width: `${project.progressPercent}%` }} />
          </div>
        </Card>
        {isAdmin && (
          <Card className="p-4">
            <p className="text-xs text-[#6B7280]">Budget</p>
            <p className="mt-1 text-2xl font-bold text-[#252525] dark:text-white">{formatCurrency(project.budget)}</p>
          </Card>
        )}
        <Card className="p-4">
          <p className="text-xs text-[#6B7280]">Department</p>
          <p className="mt-1 text-lg font-semibold text-[#252525] dark:text-white">{project.departmentName || '—'}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[#6B7280]">Team Size</p>
          <p className="mt-1 text-2xl font-bold text-[#252525] dark:text-white">{members.length}</p>
        </Card>
      </div>

      {project.description && (
        <Card className="p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Project Scope</h3>
          <p className="mt-2 text-sm text-[#252525] dark:text-gray-200 whitespace-pre-line">{project.description}</p>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Milestones */}
        <Card>
          <CardHeader
            title="Milestones"
            subtitle="Completion automatically recalculates project progress"
            action={
              canManage && (
                <Button size="sm" onClick={() => setMilestoneModal(true)}>
                  <Plus className="h-4 w-4" /> Add Milestone
                </Button>
              )
            }
          />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {milestones.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">No milestones added yet.</p>
            ) : (
              milestones.map((ms) => (
                <div key={ms.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-[#252525] dark:text-white">{ms.title}</p>
                    {ms.description && <p className="text-xs text-[#6B7280] mt-0.5">{ms.description}</p>}
                    <p className="text-[11px] text-[#6B7280] mt-1">Due {formatDate(ms.dueDate)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge value={ms.status} />
                    {canManage && ms.status !== 'COMPLETED' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => toggleMilestoneMutation.mutate({ milestoneId: ms.id, status: 'COMPLETED' })}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Complete
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Project Team */}
        <Card>
          <CardHeader title="Project Team" subtitle="Assigned project manager and specialists" />
          <div className="p-5 space-y-4">
            {canManage && (
              <div className="flex gap-2">
                <Select value={selectedEmpId} onChange={(e) => setSelectedEmpId(e.target.value)}>
                  <option value="">Select employee to assign...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
                  ))}
                </Select>
                <Button disabled={!selectedEmpId} loading={addMemberMutation.isPending} onClick={() => addMemberMutation.mutate()}>
                  <UserPlus className="h-4 w-4" /> Add
                </Button>
              </div>
            )}
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
              {members.map((m) => (
                <div key={m.employeeId} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-medium text-[#252525] dark:text-white">{m.fullName}</p>
                    <p className="text-xs text-[#6B7280]">{m.employeeCode} · {m.projectRole}</p>
                  </div>
                  {canManage && (
                    <Button variant="ghost" size="sm" onClick={() => removeMemberMutation.mutate(m.employeeId)}>
                      <Trash2 className="h-4 w-4 text-[#991B1B]" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Discussion / Client Feedback Thread */}
      <Card>
        <CardHeader title="Project Updates & Client Communication" subtitle="Direct communication between Kygon delivery leads and client stakeholders" />
        <div className="p-5 space-y-4">
          {canComment && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (commentText.trim()) addCommentMutation.mutate();
              }}
              className="flex gap-2"
            >
              <Input
                placeholder="Write a project update, feedback, or question..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <Button type="submit" loading={addCommentMutation.isPending} disabled={!commentText.trim()}>
                <Send className="h-4 w-4" /> Post
              </Button>
            </form>
          )}

          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {comments.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6B7280]">No updates or comments posted yet.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="py-3">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-[#DC2626]">{c.authorName}</span>
                    <span className="text-[#6B7280]">{formatDateTime(c.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm text-[#252525] dark:text-gray-200">{c.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </Card>

      <Modal open={milestoneModal} onClose={() => setMilestoneModal(false)} title="Add Project Milestone">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMilestoneMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Milestone Title *</Label>
            <Input required value={milestoneForm.title} onChange={(e) => setMilestoneForm({ ...milestoneForm, title: e.target.value })} />
          </div>
          <div>
            <Label>Due Date</Label>
            <Input type="date" value={milestoneForm.dueDate} onChange={(e) => setMilestoneForm({ ...milestoneForm, dueDate: e.target.value })} />
          </div>
          <div>
            <Label>Description</Label>
            <Textarea value={milestoneForm.description} onChange={(e) => setMilestoneForm({ ...milestoneForm, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setMilestoneModal(false)}>Cancel</Button>
            <Button type="submit" loading={createMilestoneMutation.isPending}>Add Milestone</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

