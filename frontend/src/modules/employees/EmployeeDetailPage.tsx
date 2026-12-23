import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Download, Edit2, Upload, FileText, Mail, Phone, MapPin, Shield, IndianRupee, Plus, Send, Trash2, Wallet } from 'lucide-react';
import { employeeService } from '@/services/employeeService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Button, Card, CardHeader, ErrorState, Input, Label, LoadingState, PageHeader, StatCard } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  AddEditEmployeePayoutModal,
  SendEmployeePayoutModal,
} from '@/modules/employees/EmployeePayoutModals';
import { formatCurrency, formatDate, formatDateTime, formatFileSize, formatLabel, getErrorMessage, triggerBlobDownload } from '@/utils/format';
import type { EmployeePayoutItem } from '@/types';

export const EmployeeDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [docTitle, setDocTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [editingPayout, setEditingPayout] = useState<EmployeePayoutItem | null>(null);
  const [sendingPayout, setSendingPayout] = useState<EmployeePayoutItem | null>(null);
  const [sendAllOpen, setSendAllOpen] = useState(false);

  const isAdmin = hasRole('SUPER_ADMIN');

  const { data: emp, isLoading, error, refetch } = useQuery({
    queryKey: ['employee', id],
    queryFn: () => employeeService.getById(id!),
    enabled: Boolean(id),
  });

  const canViewPayouts = Boolean(emp && (isAdmin || user?.id === emp.userId));

  const { data: payoutOverview } = useQuery({
    queryKey: ['employee-payouts', id],
    queryFn: () => employeeService.getPayouts(id!),
    enabled: Boolean(id && canViewPayouts),
  });

  const canViewDocs = Boolean(
    emp && (hasRole('SUPER_ADMIN') || hasRole('MANAGER') || user?.id === emp.userId)
  );

  const { data: docs = [] } = useQuery({
    queryKey: ['employee-docs', id],
    queryFn: () => employeeService.listDocuments(id!),
    enabled: Boolean(id && canViewDocs),
  });

  const uploadDocMutation = useMutation({
    mutationFn: () => employeeService.uploadDocument(id!, docTitle || selectedFile!.name, selectedFile!),
    onSuccess: () => {
      showToast('Employee document uploaded', 'success');
      setDocTitle('');
      setSelectedFile(null);
      queryClient.invalidateQueries({ queryKey: ['employee-docs', id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const deletePayoutMutation = useMutation({
    mutationFn: (payoutId: string) => employeeService.deletePayout(id!, payoutId),
    onSuccess: () => {
      showToast('Payout deleted', 'success');
      queryClient.invalidateQueries({ queryKey: ['employee', id] });
      queryClient.invalidateQueries({ queryKey: ['employee-payouts', id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState label="Loading employee profile..." />;
  if (error || !emp) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;

  const canUpload = hasRole('SUPER_ADMIN') || user?.id === emp.userId;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/employees">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" /> Back to Directory
          </Button>
        </Link>
      </div>

      <PageHeader
        title={emp.fullName}
        subtitle={`${emp.employeeCode} · ${emp.designationTitle || 'Team Member'} · ${emp.departmentName || 'Unassigned Department'}`}
        actions={<StatusBadge value={emp.employmentStatus} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FEE2E2] text-lg font-bold text-[#DC2626]">
              {emp.firstName.charAt(0)}{emp.lastName.charAt(0)}
            </div>
            <div>
              <p className="text-base font-semibold text-[#252525] dark:text-white">{emp.fullName}</p>
              <p className="text-xs text-[#DC2626] font-semibold">{emp.employeeCode}</p>
              <p className="text-xs text-[#6B7280]">{emp.employmentType.replace('_', ' ')}</p>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[#E5E7EB] pt-4 text-xs dark:border-[#2E3038]">
            <p className="flex items-center gap-2 text-[#252525] dark:text-gray-200">
              <Mail className="h-4 w-4 text-[#6B7280]" /> {emp.email}
            </p>
            <p className="flex items-center gap-2 text-[#252525] dark:text-gray-200">
              <Phone className="h-4 w-4 text-[#6B7280]" /> {emp.phone || 'Not provided'}
            </p>
            <p className="flex items-center gap-2 text-[#252525] dark:text-gray-200">
              <MapPin className="h-4 w-4 text-[#6B7280]" /> {emp.address || 'Not provided'}
            </p>
            <p className="flex items-center gap-2 text-[#252525] dark:text-gray-200">
              <Shield className="h-4 w-4 text-[#6B7280]" /> Emergency: {emp.emergencyContactName || '—'} ({emp.emergencyContactPhone || '—'})
            </p>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Employment Details & Work History" />
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 text-sm">
            <div>
              <p className="text-xs text-[#6B7280]">Department</p>
              <p className="font-medium text-[#252525] dark:text-white">{emp.departmentName || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Designation</p>
              <p className="font-medium text-[#252525] dark:text-white">{emp.designationTitle || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Reporting Manager</p>
              <p className="font-medium text-[#252525] dark:text-white">{emp.reportingManagerName || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Joining Date</p>
              <p className="font-medium text-[#252525] dark:text-white">{formatDate(emp.joiningDate)}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Leave Balance</p>
              <p className="font-medium text-[#252525] dark:text-white">{emp.leaveBalance} days remaining</p>
            </div>
            {emp.salary != null && (
              <div>
                <p className="text-xs text-[#6B7280]">Compensation</p>
                <p className="font-semibold text-[#252525] dark:text-white">{formatCurrency(emp.salary)}</p>
              </div>
            )}
            <div className="sm:col-span-2 border-t border-[#E5E7EB] pt-4 dark:border-[#2E3038]">
              <p className="text-xs text-[#6B7280] mb-1">Work History & Background</p>
              <p className="text-sm text-[#252525] dark:text-gray-200 whitespace-pre-line">
                {emp.workHistory || 'No work history notes recorded yet.'}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {canViewPayouts && payoutOverview && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Total Earned"
              value={formatCurrency(payoutOverview.totalEarned)}
              subtext={`${payoutOverview.payoutCount} payout record${payoutOverview.payoutCount === 1 ? '' : 's'}`}
              icon={<Wallet className="h-5 w-5" />}
              accent="green"
            />
            <StatCard
              label="Paid"
              value={formatCurrency(payoutOverview.paidAmount)}
              subtext="Completed payouts sent"
              icon={<CheckCircle2 className="h-5 w-5" />}
              accent="green"
            />
            <StatCard
              label="Pending Payout"
              value={formatCurrency(payoutOverview.pendingPayoutAmount)}
              subtext="Awaiting payout transfer"
              icon={<IndianRupee className="h-5 w-5" />}
              accent={payoutOverview.pendingPayoutAmount > 0 ? 'orange' : 'neutral'}
            />
          </div>

          <Card>
            <CardHeader
              title="Payout & Earnings Ledger"
              subtitle={`Manage pending payouts, edit amounts, and mark sent payments for ${emp.fullName}`}
              action={
                isAdmin && (
                  <div className="flex flex-wrap gap-2">
                    {payoutOverview.pendingPayoutAmount > 0 && (
                      <Button variant="secondary" size="sm" onClick={() => setSendAllOpen(true)}>
                        <Send className="h-3.5 w-3.5 text-[#DC2626]" /> Send Pending ({formatCurrency(payoutOverview.pendingPayoutAmount)})
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={() => {
                        setEditingPayout(null);
                        setPayoutModalOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Payout
                    </Button>
                  </div>
                )
              }
            />
            {payoutOverview.payouts.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">
                No payouts recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                    <tr>
                      <th className="px-4 py-2.5">Title & Details</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                      {isAdmin && <th className="px-4 py-2.5 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                    {payoutOverview.payouts.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#252525] dark:text-white">{p.title}</p>
                          <p className="text-[11px] text-[#6B7280]">
                            {p.paidAt
                              ? `Sent ${formatDateTime(p.paidAt)}${p.paymentMethod ? ` · ${formatLabel(p.paymentMethod)}` : ''}${p.paymentReference ? ` · Ref: ${p.paymentReference}` : ''}`
                              : `Added ${formatDateTime(p.approvedAt)}${p.notes ? ` · ${p.notes}` : ''}`}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge value={p.status === 'PAYMENT_PENDING' ? 'PENDING' : p.status} />
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-[#252525] dark:text-white whitespace-nowrap">
                          {formatCurrency(p.amount)}
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {p.status !== 'PAID' && (
                                <Button size="sm" onClick={() => setSendingPayout(p)}>
                                  <Send className="h-3.5 w-3.5" /> Send
                                </Button>
                              )}
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setEditingPayout(p);
                                  setPayoutModalOpen(true);
                                }}
                              >
                                <Edit2 className="h-3.5 w-3.5" /> Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Delete payout"
                                onClick={() => deletePayoutMutation.mutate(p.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {canViewDocs && (
        <Card>
          <CardHeader title="Employee Documents" subtitle="Confidential HR records stored in private object storage" />
          <div className="p-5 space-y-4">
            {canUpload && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (selectedFile) uploadDocMutation.mutate();
                }}
                className="flex flex-wrap items-end gap-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 dark:border-[#2E3038] dark:bg-[#16171B]"
              >
                <div className="flex-1 min-w-[200px]">
                  <Label>Document Title</Label>
                  <Input
                    placeholder="e.g. Signed Employment Contract"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                  />
                </div>
                <div className="flex-1 min-w-[220px]">
                  <Label>Select File</Label>
                  <Input
                    type="file"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                </div>
                <Button type="submit" disabled={!selectedFile} loading={uploadDocMutation.isPending}>
                  <Upload className="h-4 w-4" /> Upload
                </Button>
              </form>
            )}

            {docs.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-4 text-center">No documents uploaded for this employee.</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {docs.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                      <FileText className="h-4 w-4 text-[#DC2626]" />
                      <div>
                        <p className="text-sm font-medium text-[#252525] dark:text-white">{doc.title}</p>
                        <p className="text-xs text-[#6B7280]">
                          {doc.fileName} · {formatFileSize(doc.fileSize)} · {formatDate(doc.uploadedAt)}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        try {
                          const blob = await employeeService.downloadDocument(emp.id, doc.id);
                          triggerBlobDownload(blob, doc.fileName);
                        } catch (err) {
                          showToast(getErrorMessage(err), 'error');
                        }
                      }}
                    >
                      <Download className="h-4 w-4" /> Download
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {isAdmin && (
        <>
          <AddEditEmployeePayoutModal
            employee={
              payoutModalOpen
                ? {
                    id: emp.id,
                    employeeCode: emp.employeeCode,
                    fullName: emp.fullName,
                    pendingPayoutAmount: payoutOverview?.pendingPayoutAmount,
                  }
                : null
            }
            editingPayout={editingPayout}
            onClose={() => {
              setPayoutModalOpen(false);
              setEditingPayout(null);
            }}
          />

          <SendEmployeePayoutModal
            employee={
              sendingPayout || sendAllOpen
                ? {
                    id: emp.id,
                    employeeCode: emp.employeeCode,
                    fullName: emp.fullName,
                    pendingPayoutAmount: payoutOverview?.pendingPayoutAmount,
                  }
                : null
            }
            payout={sendingPayout}
            onClose={() => {
              setSendingPayout(null);
              setSendAllOpen(false);
            }}
          />
        </>
      )}
    </div>
  );
};

