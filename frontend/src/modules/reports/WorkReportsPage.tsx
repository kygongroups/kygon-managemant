import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, CheckCircle, AlertTriangle, Send, Clock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { workReportService } from '@/services/workReportService';
import { projectService } from '@/services/projectService';
import { taskService } from '@/services/taskService';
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
import { formatDate, formatDateTime, getErrorMessage } from '@/utils/format';

export const WorkReportsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const canReview = hasRole('SUPER_ADMIN', 'MANAGER');

  const [statusFilter, setStatusFilter] = useState('');
  const [submitModal, setSubmitModal] = useState(false);
  const [commentMap, setCommentMap] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    reportDate: new Date().toISOString().slice(0, 10),
    projectId: '',
    taskId: '',
    completedWork: '',
    pendingWork: '',
    workDescription: '',
    timeSpentHours: '8',
    challenges: '',
    nextWorkingPlan: '',
  });

  const { data: reports = [], isLoading, error, refetch } = useQuery({
    queryKey: ['work-reports', statusFilter],
    queryFn: () => workReportService.list({ status: statusFilter || undefined }),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-compact'],
    queryFn: () => projectService.list({ archived: false }),
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ['tasks-compact'],
    queryFn: () => taskService.list(),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      workReportService.submit({
        ...form,
        projectId: form.projectId || undefined,
        taskId: form.taskId || undefined,
        timeSpentHours: Number(form.timeSpentHours),
      }),
    onSuccess: () => {
      showToast('Daily work report submitted', 'success');
      setSubmitModal(false);
      setForm({
        reportDate: new Date().toISOString().slice(0, 10),
        projectId: '',
        taskId: '',
        completedWork: '',
        pendingWork: '',
        workDescription: '',
        timeSpentHours: '8',
        challenges: '',
        nextWorkingPlan: '',
      });
      queryClient.invalidateQueries({ queryKey: ['work-reports'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'MODIFICATIONS_REQUESTED' }) =>
      workReportService.review(id, status, commentMap[id]),
    onSuccess: () => {
      showToast('Work report reviewed', 'success');
      queryClient.invalidateQueries({ queryKey: ['work-reports'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const commentMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      workReportService.addComment(id, content),
    onSuccess: (_, vars) => {
      setCommentMap((prev) => ({ ...prev, [vars.id]: '' }));
      queryClient.invalidateQueries({ queryKey: ['work-reports'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const totalHoursLogged = reports.reduce((sum, r) => sum + Number(r.timeSpentHours || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Work Reports"
        subtitle="Submit daily task execution logs, time spent, blockers, and manager reviews."
        actions={
          <div className="flex items-center gap-3">
            <span className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#252525] dark:border-[#2E3038] dark:bg-[#1D1E22] dark:text-white">
              Total Hours Shown: <span className="text-[#DC2626]">{totalHoursLogged.toFixed(1)}h</span>
            </span>
            <Button onClick={() => setSubmitModal(true)}>
              <Plus className="h-4 w-4" /> Submit Daily Report
            </Button>
          </div>
        }
      />

      <Card className="p-4 flex items-center justify-between gap-4">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-56">
          <option value="">All Statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="APPROVED">Approved</option>
          <option value="MODIFICATIONS_REQUESTED">Modifications Requested</option>
        </Select>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading work reports..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : reports.length === 0 ? (
        <EmptyState
          title="No daily work reports yet"
          description="Submit your daily work report to keep your team lead informed."
          action={<Button onClick={() => setSubmitModal(true)}><Plus className="h-4 w-4" /> Submit Report</Button>}
        />
      ) : (
        <div className="space-y-4">
          {reports.map((rep) => (
            <Card key={rep.id} className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#252525] dark:text-white">{rep.employeeName}</span>
                    <span className="text-xs text-[#6B7280]">({rep.employeeCode})</span>
                    <span className="inline-flex items-center gap-1 rounded bg-[#F3F4F6] px-2 py-0.5 text-xs font-medium dark:bg-gray-800">
                      <Clock className="h-3 w-3 text-[#DC2626]" /> {rep.timeSpentHours}h
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {formatDate(rep.reportDate)}
                    {rep.projectName ? ` · ${rep.projectName}` : ''}
                    {rep.taskTitle ? ` · ${rep.taskTitle}` : ''}
                  </p>
                </div>
                <StatusBadge value={rep.status} />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
                <div className="rounded-lg bg-[#F9FAFB] p-3 dark:bg-[#16171B]">
                  <p className="font-semibold text-[#252525] dark:text-gray-200">Completed Work</p>
                  <p className="mt-1 text-[#6B7280] whitespace-pre-line">{rep.completedWork}</p>
                </div>
                <div className="rounded-lg bg-[#F9FAFB] p-3 dark:bg-[#16171B]">
                  <p className="font-semibold text-[#252525] dark:text-gray-200">Summary & Next Plan</p>
                  <p className="mt-1 text-[#6B7280] whitespace-pre-line">{rep.workDescription}</p>
                  {rep.nextWorkingPlan && (
                    <p className="mt-2 text-[#252525] dark:text-gray-300">
                      <span className="font-semibold">Next:</span> {rep.nextWorkingPlan}
                    </p>
                  )}
                </div>
              </div>

              {(rep.pendingWork || rep.challenges) && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs text-[#6B7280]">
                  {rep.pendingWork && <p><span className="font-semibold text-[#252525] dark:text-gray-200">Pending:</span> {rep.pendingWork}</p>}
                  {rep.challenges && <p><span className="font-semibold text-[#991B1B]">Challenges:</span> {rep.challenges}</p>}
                </div>
              )}

              {/* Comments & Manager Review */}
              <div className="border-t border-[#E5E7EB] pt-3 space-y-3 dark:border-[#2E3038]">
                {rep.comments.length > 0 && (
                  <div className="space-y-1.5">
                    {rep.comments.map((c) => (
                      <div key={c.id} className="rounded bg-[#F9FAFB] px-3 py-2 text-xs dark:bg-[#16171B]">
                        <span className="font-semibold text-[#DC2626]">{c.authorName}:</span>{' '}
                        <span className="text-[#252525] dark:text-gray-200">{c.content}</span>{' '}
                        <span className="text-[10px] text-[#6B7280] ml-2">{formatDateTime(c.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 items-center">
                  <Input
                    placeholder="Add review comment or note..."
                    className="flex-1 min-w-[200px]"
                    value={commentMap[rep.id] || ''}
                    onChange={(e) => setCommentMap((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!commentMap[rep.id]?.trim()}
                    onClick={() => commentMutation.mutate({ id: rep.id, content: commentMap[rep.id] })}
                  >
                    <Send className="h-3.5 w-3.5" /> Comment
                  </Button>
                  {canReview && rep.status === 'SUBMITTED' && (
                    <>
                      <Button size="sm" onClick={() => reviewMutation.mutate({ id: rep.id, status: 'APPROVED' })}>
                        <CheckCircle className="h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => reviewMutation.mutate({ id: rep.id, status: 'MODIFICATIONS_REQUESTED' })}
                      >
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> Request Changes
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={submitModal} onClose={() => setSubmitModal(false)} title="Submit Daily Work Report" maxWidth="max-w-2xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <Label>Report Date *</Label>
              <Input type="date" required value={form.reportDate} onChange={(e) => setForm({ ...form, reportDate: e.target.value })} />
            </div>
            <div>
              <Label>Time Spent (Hours) *</Label>
              <Input type="number" step="0.25" min="0.25" required value={form.timeSpentHours} onChange={(e) => setForm({ ...form, timeSpentHours: e.target.value })} />
            </div>
            <div>
              <Label>Project</Label>
              <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
                <option value="">General</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label>Related Task (Optional)</Label>
            <Select value={form.taskId} onChange={(e) => setForm({ ...form, taskId: e.target.value })}>
              <option value="">None</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Completed Work *</Label>
            <Textarea required value={form.completedWork} onChange={(e) => setForm({ ...form, completedWork: e.target.value })} />
          </div>
          <div>
            <Label>Detailed Work Description *</Label>
            <Textarea required value={form.workDescription} onChange={(e) => setForm({ ...form, workDescription: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Pending Work</Label>
              <Textarea value={form.pendingWork} onChange={(e) => setForm({ ...form, pendingWork: e.target.value })} />
            </div>
            <div>
              <Label>Challenges / Blockers</Label>
              <Textarea value={form.challenges} onChange={(e) => setForm({ ...form, challenges: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Next Working Plan</Label>
            <Input value={form.nextWorkingPlan} onChange={(e) => setForm({ ...form, nextWorkingPlan: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSubmitModal(false)}>Cancel</Button>
            <Button type="submit" loading={submitMutation.isPending}>Submit Report</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

