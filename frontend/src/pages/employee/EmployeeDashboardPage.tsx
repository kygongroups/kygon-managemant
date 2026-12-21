import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  IndianRupee,
  Paperclip,
  PlayCircle,
  Send,
  Upload,
  Wallet,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { taskService } from '@/services/taskService';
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
import type { Task } from '@/types';

const APPROVED_STATES = new Set(['APPROVED', 'PAYMENT_PENDING', 'PAID']);

export const EmployeeDashboardPage: React.FC<{ data?: Record<string, any> }> = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'assigned' | 'completed' | 'payments'>('assigned');
  const [submitModalTask, setSubmitModalTask] = useState<Task | null>(null);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [workFiles, setWorkFiles] = useState<File[]>([]);
  const [extraFile, setExtraFile] = useState<File | null>(null);

  const {
    data: tasks = [],
    isLoading: tasksLoading,
    error: tasksError,
    refetch: refetchTasks,
  } = useQuery({
    queryKey: ['my-tasks'],
    queryFn: () => taskService.list(),
  });

  const {
    data: myPayments,
    isLoading: payLoading,
    error: payError,
  } = useQuery({
    queryKey: ['my-task-payments'],
    queryFn: taskService.myPayments,
  });

  const { data: taskDetail } = useQuery({
    queryKey: ['my-task-detail', detailTaskId],
    queryFn: () => taskService.getById(detailTaskId!),
    enabled: Boolean(detailTaskId),
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['my-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['my-task-payments'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    if (detailTaskId) {
      queryClient.invalidateQueries({ queryKey: ['my-task-detail', detailTaskId] });
    }
  };

  const startWorkMutation = useMutation({
    mutationFn: (id: string) => taskService.updateStatus(id, 'IN_PROGRESS'),
    onSuccess: () => {
      showToast('Task marked In Progress', 'success');
      refreshAll();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!submitModalTask) return;
      for (const file of workFiles) {
        await taskService.uploadAttachment(submitModalTask.id, file);
      }
      return taskService.submitWork(submitModalTask.id, {
        submissionNotes: submissionNotes.trim() || undefined,
      });
    },
    onSuccess: () => {
      showToast('Completed task submitted for Owner review', 'success');
      setSubmitModalTask(null);
      setSubmissionNotes('');
      setWorkFiles([]);
      refreshAll();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const attachMutation = useMutation({
    mutationFn: () => taskService.uploadAttachment(detailTaskId!, extraFile!),
    onSuccess: () => {
      showToast('Work file uploaded', 'success');
      setExtraFile(null);
      refreshAll();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const { assignedTasks, completedTasks } = useMemo(() => {
    const active: Task[] = [];
    const done: Task[] = [];
    for (const t of tasks) {
      const pStatus = t.paymentStatus || 'NOT_SUBMITTED';
      if (
        pStatus === 'SUBMITTED' ||
        pStatus === 'UNDER_REVIEW' ||
        APPROVED_STATES.has(pStatus) ||
        t.status === 'COMPLETED'
      ) {
        done.push(t);
      } else {
        active.push(t);
      }
    }
    return { assignedTasks: active, completedTasks: done };
  }, [tasks]);

  if (tasksLoading || payLoading) return <LoadingState label="Loading your tasks & payment records..." />;
  if (tasksError || payError) {
    return (
      <ErrorState
        message={getErrorMessage(tasksError || payError)}
        onRetry={() => refetchTasks()}
      />
    );
  }

  const totalApprovedPayable = myPayments?.totalApprovedPayable ?? 0;
  const totalPaid = myPayments?.totalPaid ?? 0;
  const approvedPayments = myPayments?.payments ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Assigned Tasks & Payments"
        subtitle="View your assigned tasks, deadlines, payment amounts, upload work, and track approved payments."
      />

      {/* Focused 4-card Employee KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="My Assigned Tasks"
          value={assignedTasks.length}
          subtext={`Total tasks assigned: ${tasks.length}`}
          icon={<ClipboardCheck className="h-5 w-5" />}
          accent="red"
        />
        <StatCard
          label="My Completed Tasks"
          value={completedTasks.length}
          subtext="Submitted, under review, or approved"
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="green"
        />
        <StatCard
          label="My Approved Payable"
          value={formatCurrency(totalApprovedPayable)}
          subtext="Approved work awaiting payout"
          icon={<IndianRupee className="h-5 w-5" />}
          accent="orange"
        />
        <StatCard
          label="Total Paid"
          value={formatCurrency(totalPaid)}
          subtext={`${approvedPayments.length} approved payout record${approvedPayments.length === 1 ? '' : 's'}`}
          icon={<Wallet className="h-5 w-5" />}
          accent="green"
        />
      </div>

      {/* Section Tabs */}
      <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-1 dark:border-[#2E3038] dark:bg-[#1D1E22]">
        {(
          [
            { id: 'assigned', label: `My Assigned Tasks (${assignedTasks.length})` },
            { id: 'completed', label: `My Completed Tasks (${completedTasks.length})` },
            { id: 'payments', label: `My Approved Payments (${approvedPayments.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              tab === item.id
                ? 'bg-[#DC2626] text-white'
                : 'text-[#6B7280] hover:text-[#252525] dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'assigned' && (
        <div className="space-y-4">
          {assignedTasks.length === 0 ? (
            <Card>
              <EmptyState
                title="No pending assigned tasks"
                description="All assigned tasks have been submitted or completed. Check My Completed Tasks or My Approved Payments."
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {assignedTasks.map((task) => {
                const pStatus = task.paymentStatus || 'NOT_SUBMITTED';
                return (
                  <Card key={task.id} className="p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#252525] dark:text-white">
                            {task.title}
                          </h3>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#6B7280]">
                            <Clock className="h-3.5 w-3.5" />
                            Deadline:{' '}
                            <span className={task.overdue ? 'font-semibold text-[#991B1B]' : 'font-medium text-[#252525] dark:text-gray-200'}>
                              {formatDate(task.dueDate)}
                              {task.overdue ? ' (Overdue)' : ''}
                            </span>
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] font-medium uppercase text-[#6B7280]">Task Payment</p>
                          <p className="text-lg font-bold text-[#DC2626]">
                            {formatCurrency(task.taskAmount ?? 0)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge value={task.status} />
                        <StatusBadge value={pStatus} />
                        <StatusBadge value={task.priority} />
                      </div>

                      <div className="text-sm text-[#252525] dark:text-gray-200 whitespace-pre-line">
                        {task.description || 'No description provided.'}
                      </div>

                      {task.requirements && (
                        <div className="rounded-lg bg-[#F9FAFB] p-3 text-xs dark:bg-[#16171B]">
                          <p className="font-semibold uppercase text-[#6B7280]">Requirements</p>
                          <p className="mt-1 text-[#252525] dark:text-gray-200 whitespace-pre-line">
                            {task.requirements}
                          </p>
                        </div>
                      )}

                      {pStatus === 'REVISION_REQUIRED' && task.reviewComment && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                          <p className="font-semibold">Owner Revision Note:</p>
                          <p className="mt-0.5">{task.reviewComment}</p>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 dark:border-[#2E3038]">
                      <Button variant="secondary" size="sm" onClick={() => setDetailTaskId(task.id)}>
                        <Paperclip className="h-3.5 w-3.5" /> Work Files ({task.attachmentCount ?? 0})
                      </Button>
                      <div className="flex flex-wrap gap-2">
                        {(task.status === 'TODO' || task.status === 'ASSIGNED') && (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={startWorkMutation.isPending}
                            onClick={() => startWorkMutation.mutate(task.id)}
                          >
                            <PlayCircle className="h-3.5 w-3.5" /> Start Task
                          </Button>
                        )}
                        <Button
                          size="sm"
                          onClick={() => {
                            setSubmitModalTask(task);
                            setSubmissionNotes(task.submissionNotes || '');
                            setWorkFiles([]);
                          }}
                        >
                          <Send className="h-3.5 w-3.5" /> Submit Completed Task
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'completed' && (
        <Card className="overflow-hidden">
          <CardHeader
            title="My Completed & Submitted Tasks"
            subtitle="Track owner review status and task payout progress"
          />
          {completedTasks.length === 0 ? (
            <EmptyState
              title="No completed tasks yet"
              description="Once you submit an assigned task for review, it will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                  <tr>
                    <th className="px-4 py-3">Task & Description</th>
                    <th className="px-4 py-3">Deadline</th>
                    <th className="px-4 py-3">Submitted</th>
                    <th className="px-4 py-3 text-right">Task Amount</th>
                    <th className="px-4 py-3">Task Status</th>
                    <th className="px-4 py-3">Payment Status</th>
                    <th className="px-4 py-3 text-right">Files</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                  {completedTasks.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                      <td className="px-4 py-3 max-w-sm">
                        <p className="font-semibold text-sm text-[#252525] dark:text-white">{t.title}</p>
                        <p className="text-[11px] text-[#6B7280] line-clamp-2">{t.description || '—'}</p>
                        {t.reviewComment && (
                          <p className="mt-1 text-[11px] text-[#DC2626]">Owner Note: {t.reviewComment}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#6B7280] whitespace-nowrap">{formatDate(t.dueDate)}</td>
                      <td className="px-4 py-3 text-[#6B7280] whitespace-nowrap">
                        {t.submittedAt ? formatDateTime(t.submittedAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[#252525] dark:text-white whitespace-nowrap">
                        {formatCurrency(t.taskAmount ?? 0)}
                      </td>
                      <td className="px-4 py-3"><StatusBadge value={t.status} /></td>
                      <td className="px-4 py-3"><StatusBadge value={t.paymentStatus || 'NOT_SUBMITTED'} /></td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="secondary" size="sm" onClick={() => setDetailTaskId(t.id)}>
                          <Paperclip className="h-3.5 w-3.5" /> ({t.attachmentCount ?? 0})
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'payments' && (
        <Card className="overflow-hidden">
          <CardHeader
            title="My Approved Payments"
            subtitle={`Approved Payable: ${formatCurrency(totalApprovedPayable)} · Total Paid: ${formatCurrency(totalPaid)}`}
          />
          {approvedPayments.length === 0 ? (
            <EmptyState
              title="No approved payments yet"
              description="Once the Owner approves your completed task submission, the task payment becomes payable here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                  <tr>
                    <th className="px-4 py-3">Task</th>
                    <th className="px-4 py-3">Approved Date</th>
                    <th className="px-4 py-3">Paid Date</th>
                    <th className="px-4 py-3">Method & Reference</th>
                    <th className="px-4 py-3 text-right">Payment Amount</th>
                    <th className="px-4 py-3">Payment Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                  {approvedPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-semibold text-[#252525] dark:text-white">{p.taskTitle}</td>
                      <td className="px-4 py-3 text-[#6B7280]">{formatDateTime(p.approvedAt)}</td>
                      <td className="px-4 py-3 text-[#6B7280]">{p.paidAt ? formatDateTime(p.paidAt) : 'Pending Payout'}</td>
                      <td className="px-4 py-3 text-[#6B7280]">
                        {p.paymentMethod ? formatLabel(p.paymentMethod) : '—'}
                        {p.paymentReference ? ` · Ref: ${p.paymentReference}` : ''}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="px-4 py-3"><StatusBadge value={p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Submit Completed Task Modal */}
      <Modal
        open={Boolean(submitModalTask)}
        onClose={() => setSubmitModalTask(null)}
        title="Submit Completed Task"
        subtitle={
          submitModalTask
            ? `${submitModalTask.title} · Task Payment: ${formatCurrency(submitModalTask.taskAmount ?? 0)}`
            : ''
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Work Completion Notes</Label>
            <Textarea
              required
              placeholder="Summarize what you completed, links, deliverables, or notes for the Owner..."
              value={submissionNotes}
              onChange={(e) => setSubmissionNotes(e.target.value)}
            />
          </div>
          <div>
            <Label>Upload Work Files (Optional)</Label>
            <Input
              type="file"
              multiple
              onChange={(e) => setWorkFiles(Array.from(e.target.files || []))}
            />
            {workFiles.length > 0 && (
              <p className="mt-1 text-xs text-[#6B7280]">
                {workFiles.length} file{workFiles.length === 1 ? '' : 's'} ready to upload:{' '}
                {workFiles.map((f) => f.name).join(', ')}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSubmitModalTask(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitMutation.isPending}>
              <Upload className="h-4 w-4" /> Submit Work for Review
            </Button>
          </div>
        </form>
      </Modal>

      {/* Task Details & Work Files Modal */}
      <Modal
        open={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        title={taskDetail?.task.title || 'Task Details'}
        subtitle={
          taskDetail
            ? `Deadline: ${formatDate(taskDetail.task.dueDate)} · Payment Amount: ${formatCurrency(taskDetail.task.taskAmount ?? 0)}`
            : ''
        }
      >
        {taskDetail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <StatusBadge value={taskDetail.task.status} />
              <StatusBadge value={taskDetail.task.paymentStatus || 'NOT_SUBMITTED'} />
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

            <div className="border-t border-[#E5E7EB] pt-3 dark:border-[#2E3038]">
              <p className="text-xs font-bold uppercase text-[#6B7280] mb-2">Uploaded Work Files</p>
              {!APPROVED_STATES.has(taskDetail.task.paymentStatus || '') && (
                <div className="flex gap-2 mb-3">
                  <Input type="file" onChange={(e) => setExtraFile(e.target.files?.[0] || null)} />
                  <Button
                    size="sm"
                    disabled={!extraFile}
                    loading={attachMutation.isPending}
                    onClick={() => attachMutation.mutate()}
                  >
                    Upload
                  </Button>
                </div>
              )}
              {taskDetail.attachments.length === 0 ? (
                <p className="text-xs text-[#6B7280]">No work files uploaded yet.</p>
              ) : (
                taskDetail.attachments.map((att) => (
                  <div key={att.id} className="flex items-center justify-between py-1.5 text-xs">
                    <span>
                      {att.fileName} ({formatFileSize(att.fileSize)})
                    </span>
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
                ))
              )}
            </div>
          </div>
        ) : (
          <LoadingState label="Loading task..." />
        )}
      </Modal>
    </div>
  );
};
