import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Plus, Send, Trash2 } from 'lucide-react';
import { employeeService } from '@/services/employeeService';
import { useToast } from '@/contexts/ToastContext';
import {
  Button,
  Input,
  Label,
  LoadingState,
  Modal,
  Select,
  Textarea,
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatCurrency, formatDateTime, formatLabel, getErrorMessage } from '@/utils/format';
import type { EmployeePayoutItem } from '@/types';

const METHODS = ['BANK_TRANSFER', 'UPI', 'CASH', 'CHECK'];

export interface PayoutEmployeeTarget {
  id: string;
  employeeCode: string;
  fullName: string;
  pendingPayoutAmount?: number;
}

function invalidatePayoutQueries(queryClient: ReturnType<typeof useQueryClient>, employeeId: string) {
  queryClient.invalidateQueries({ queryKey: ['employees'] });
  queryClient.invalidateQueries({ queryKey: ['employee', employeeId] });
  queryClient.invalidateQueries({ queryKey: ['employee-payouts', employeeId] });
  queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  queryClient.invalidateQueries({ queryKey: ['owner-task-payments'] });
  queryClient.invalidateQueries({ queryKey: ['tasks'] });
}

export const AddEditEmployeePayoutModal: React.FC<{
  employee: PayoutEmployeeTarget | null;
  editingPayout?: EmployeePayoutItem | null;
  onClose: () => void;
}> = ({ employee, editingPayout, onClose }) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    title: '',
    amount: '',
    status: 'PAYMENT_PENDING' as 'PAYMENT_PENDING' | 'PAID',
    paymentMethod: 'BANK_TRANSFER',
    paymentReference: '',
    notes: '',
  });

  useEffect(() => {
    if (!employee) return;
    if (editingPayout) {
      setForm({
        title: editingPayout.title || '',
        amount: String(editingPayout.amount ?? ''),
        status: editingPayout.status === 'PAID' ? 'PAID' : 'PAYMENT_PENDING',
        paymentMethod: editingPayout.paymentMethod || 'BANK_TRANSFER',
        paymentReference: editingPayout.paymentReference || '',
        notes: editingPayout.notes || '',
      });
    } else {
      setForm({
        title: '',
        amount: '',
        status: 'PAYMENT_PENDING',
        paymentMethod: 'BANK_TRANSFER',
        paymentReference: '',
        notes: '',
      });
    }
  }, [employee, editingPayout]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: form.title.trim(),
        amount: Number(form.amount),
        status: form.status,
        paymentMethod: form.status === 'PAID' ? form.paymentMethod : undefined,
        paymentReference: form.paymentReference.trim() || undefined,
        notes: form.notes.trim() || undefined,
      };
      return editingPayout
        ? employeeService.updatePayout(employee!.id, editingPayout.id, payload)
        : employeeService.addPayout(employee!.id, payload);
    },
    onSuccess: () => {
      showToast(editingPayout ? 'Employee payout updated' : 'Employee payout added', 'success');
      if (employee) invalidatePayoutQueries(queryClient, employee.id);
      onClose();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <Modal
      open={Boolean(employee)}
      onClose={onClose}
      title={editingPayout ? `Edit Payout — ${employee?.fullName}` : `Add Payout — ${employee?.fullName}`}
      subtitle={
        employee
          ? `${employee.employeeCode} · Record a Pending Payout or Paid amount`
          : undefined
      }
      maxWidth="max-w-lg"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="space-y-4"
      >
        <div>
          <Label>Payout Title / Work Description *</Label>
          <Input
            required
            placeholder="e.g. Monthly Work Payout, Bonus, Project Commission"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>Amount (₹) *</Label>
            <Input
              type="number"
              required
              min="0.01"
              step="0.01"
              placeholder="2500"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </div>
          <div>
            <Label>Payout Status</Label>
            <Select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as 'PAYMENT_PENDING' | 'PAID' })}
            >
              <option value="PAYMENT_PENDING">Pending Payout</option>
              <option value="PAID">Paid / Sent</option>
            </Select>
          </div>
        </div>

        {form.status === 'PAID' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Payment Method</Label>
              <Select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>{formatLabel(m)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Reference / UTR</Label>
              <Input
                placeholder="UTR / Txn ID"
                value={form.paymentReference}
                onChange={(e) => setForm({ ...form, paymentReference: e.target.value })}
              />
            </div>
          </div>
        )}

        <div>
          <Label>Notes</Label>
          <Textarea
            rows={2}
            placeholder="Optional payment note or work remarks..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saveMutation.isPending}>
            {editingPayout ? 'Save Payout Changes' : 'Save Payout'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export const SendEmployeePayoutModal: React.FC<{
  employee: PayoutEmployeeTarget | null;
  payout?: EmployeePayoutItem | null;
  onClose: () => void;
}> = ({ employee, payout, onClose }) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    paymentMethod: 'BANK_TRANSFER',
    paymentReference: '',
    notes: '',
  });

  useEffect(() => {
    if (employee) {
      setForm({ paymentMethod: 'BANK_TRANSFER', paymentReference: '', notes: '' });
    }
  }, [employee, payout]);

  const sendMutation = useMutation<unknown>({
    mutationFn: async () => {
      const payload = {
        paymentMethod: form.paymentMethod,
        paymentReference: form.paymentReference.trim() || undefined,
        notes: form.notes.trim() || undefined,
      };
      return payout
        ? employeeService.sendPayout(employee!.id, payout.id, payload)
        : employeeService.sendAllPendingPayouts(employee!.id, payload);
    },
    onSuccess: () => {
      showToast('Payment marked as Sent / Paid', 'success');
      if (employee) invalidatePayoutQueries(queryClient, employee.id);
      onClose();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const amountToSend = payout ? payout.amount : employee?.pendingPayoutAmount ?? 0;

  return (
    <Modal
      open={Boolean(employee)}
      onClose={onClose}
      title={payout ? `Send Payout — ${payout.title}` : `Send Pending Payout — ${employee?.fullName}`}
      subtitle={`Mark ${formatCurrency(amountToSend)} as Sent / Paid`}
      maxWidth="max-w-md"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
          <span className="text-[#6B7280]">Amount to Send:</span>{' '}
          <span className="font-bold text-[#252525] dark:text-white">{formatCurrency(amountToSend)}</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>Payment Method</Label>
            <Select
              value={form.paymentMethod}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>{formatLabel(m)}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Reference / UTR</Label>
            <Input
              placeholder="UTR-123456"
              value={form.paymentReference}
              onChange={(e) => setForm({ ...form, paymentReference: e.target.value })}
            />
          </div>
        </div>

        <div>
          <Label>Payment Note</Label>
          <Input
            placeholder="Transferred via NEFT / UPI"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={sendMutation.isPending}>
            <Send className="h-3.5 w-3.5" /> Confirm Send Payment
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export const ManageEmployeePayoutsModal: React.FC<{
  employee: PayoutEmployeeTarget | null;
  onClose: () => void;
}> = ({ employee, onClose }) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [addEditOpen, setAddEditOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EmployeePayoutItem | null>(null);
  const [sendingItem, setSendingItem] = useState<EmployeePayoutItem | null>(null);
  const [sendAllOpen, setSendAllOpen] = useState(false);

  const { data: overview, isLoading } = useQuery({
    queryKey: ['employee-payouts', employee?.id],
    queryFn: () => employeeService.getPayouts(employee!.id),
    enabled: Boolean(employee?.id),
  });

  const deleteMutation = useMutation({
    mutationFn: (payoutId: string) => employeeService.deletePayout(employee!.id, payoutId),
    onSuccess: () => {
      showToast('Payout deleted', 'success');
      if (employee) invalidatePayoutQueries(queryClient, employee.id);
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <>
      <Modal
        open={Boolean(employee)}
        onClose={onClose}
        title={employee ? `Manage Payouts — ${employee.fullName}` : 'Manage Payouts'}
        subtitle={employee ? `${employee.employeeCode} · Add, edit, and send employee payments` : undefined}
        maxWidth="max-w-3xl"
      >
        {isLoading || !overview ? (
          <LoadingState label="Loading employee payouts..." />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-lg border border-[#E5E7EB] p-3 dark:border-[#2E3038]">
                <p className="text-[#6B7280]">Total Earned</p>
                <p className="mt-1 text-base font-bold text-[#252525] dark:text-white">{formatCurrency(overview.totalEarned)}</p>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] p-3 dark:border-[#2E3038]">
                <p className="text-[#6B7280]">Paid</p>
                <p className="mt-1 text-base font-bold text-emerald-600">{formatCurrency(overview.paidAmount)}</p>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] p-3 dark:border-[#2E3038]">
                <p className="text-[#6B7280]">Pending Payout</p>
                <p className="mt-1 text-base font-bold text-amber-600">{formatCurrency(overview.pendingPayoutAmount)}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Payout History ({overview.payoutCount})
              </p>
              <div className="flex flex-wrap gap-2">
                {overview.pendingPayoutAmount > 0 && (
                  <Button variant="secondary" size="sm" onClick={() => setSendAllOpen(true)}>
                    <Send className="h-3.5 w-3.5 text-[#DC2626]" /> Send Pending ({formatCurrency(overview.pendingPayoutAmount)})
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingItem(null);
                    setAddEditOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add Payout
                </Button>
              </div>
            </div>

            {overview.payouts.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#E5E7EB] py-8 text-center text-xs text-[#6B7280] dark:border-[#2E3038]">
                No payouts added for {overview.fullName} yet. Click Add Payout to add a Pending or Paid amount.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] dark:border-[#2E3038]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                    <tr>
                      <th className="px-3 py-2.5">Title & Details</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                    {overview.payouts.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-[#252525] dark:text-white">{p.title}</p>
                          <p className="text-[11px] text-[#6B7280]">
                            {p.paidAt
                              ? `Sent ${formatDateTime(p.paidAt)}${p.paymentMethod ? ` · ${formatLabel(p.paymentMethod)}` : ''}${p.paymentReference ? ` · Ref: ${p.paymentReference}` : ''}`
                              : `Added ${formatDateTime(p.approvedAt)}${p.notes ? ` · ${p.notes}` : ''}`}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <StatusBadge value={p.status === 'PAYMENT_PENDING' ? 'PENDING' : p.status} />
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-[#252525] dark:text-white whitespace-nowrap">
                          {formatCurrency(p.amount)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {p.status !== 'PAID' && (
                              <Button
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => setSendingItem(p)}
                              >
                                <Send className="h-3 w-3" /> Send
                              </Button>
                            )}
                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => {
                                setEditingItem(p);
                                setAddEditOpen(true);
                              }}
                            >
                              <Edit2 className="h-3 w-3" /> Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-1.5"
                              title="Delete payout"
                              onClick={() => deleteMutation.mutate(p.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      <AddEditEmployeePayoutModal
        employee={addEditOpen ? employee : null}
        editingPayout={editingItem}
        onClose={() => {
          setAddEditOpen(false);
          setEditingItem(null);
        }}
      />

      <SendEmployeePayoutModal
        employee={sendingItem ? employee : sendAllOpen && overview ? { ...employee!, pendingPayoutAmount: overview.pendingPayoutAmount } : null}
        payout={sendingItem}
        onClose={() => {
          setSendingItem(null);
          setSendAllOpen(false);
        }}
      />
    </>
  );
};
