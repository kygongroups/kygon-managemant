import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clientService } from '@/services/clientService';
import { projectService } from '@/services/projectService';
import { useToast } from '@/contexts/ToastContext';
import { Button, Input, Label, Modal, Select, Textarea } from '@/components/ui';
import { formatCurrency, getErrorMessage } from '@/utils/format';

export const EXPENSE_CATEGORIES = [
  { value: 'DEVELOPMENT', label: 'Development' },
  { value: 'HOSTING', label: 'Hosting & Cloud' },
  { value: 'SOFTWARE', label: 'Software & Licenses' },
  { value: 'HARDWARE', label: 'Hardware' },
  { value: 'INFRASTRUCTURE', label: 'Infrastructure' },
  { value: 'MARKETING', label: 'Marketing' },
  { value: 'OPERATIONS', label: 'Operations' },
  { value: 'OTHER', label: 'Other Costs' },
];

export const PAYMENT_METHODS = [
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'UPI', label: 'UPI' },
  { value: 'WIRE_TRANSFER', label: 'Wire Transfer' },
  { value: 'CARD', label: 'Card' },
  { value: 'CASH', label: 'Cash' },
  { value: 'CHEQUE', label: 'Cheque' },
];

interface ClientTarget {
  id: string;
  companyName: string;
  billingType?: string;
  monthlyAmount?: number;
  remainingBalance?: number;
}

export const RecordClientPaymentModal: React.FC<{
  client: ClientTarget | null;
  onClose: () => void;
}> = ({ client, onClose }) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'BANK_TRANSFER',
    referenceNumber: '',
    notes: '',
  });

  useEffect(() => {
    if (client) {
      const isMonthly = client.billingType === 'MONTHLY';
      const suggested = isMonthly
        ? client.monthlyAmount
        : client.remainingBalance && client.remainingBalance > 0
          ? client.remainingBalance
          : undefined;
      setForm({
        amount: suggested ? String(suggested) : '',
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: '',
        notes: isMonthly ? 'Monthly product / service payment' : '',
      });
    }
  }, [client]);

  const mutation = useMutation({
    mutationFn: () =>
      clientService.recordPayment(client!.id, {
        amount: Number(form.amount),
        paymentDate: form.paymentDate,
        paymentMethod: form.paymentMethod,
        referenceNumber: form.referenceNumber || undefined,
        notes: form.notes || undefined,
      }),
    onSuccess: () => {
      showToast('Client payment recorded', 'success');
      setForm({
        amount: '',
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: '',
        notes: '',
      });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['client', client?.id] });
      queryClient.invalidateQueries({ queryKey: ['client-financials', client?.id] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['finance-clients-summary'] });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <Modal
      open={Boolean(client)}
      onClose={onClose}
      title={`Record Payment — ${client?.companyName || ''}`}
      subtitle={
        client?.billingType === 'MONTHLY'
          ? `Monthly plan: ${formatCurrency(client.monthlyAmount ?? 0)}/mo · This month due: ${formatCurrency(client.remainingBalance ?? 0)}`
          : client?.remainingBalance !== undefined
            ? `Current remaining balance: ${formatCurrency(client.remainingBalance)}`
            : 'Log a payment received from this client'
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>Amount Received (₹) *</Label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="e.g. 15000"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </div>
          <div>
            <Label>Payment Date *</Label>
            <Input
              type="date"
              required
              value={form.paymentDate}
              onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
            />
          </div>
          <div>
            <Label>Payment Method</Label>
            <Select
              value={form.paymentMethod}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Reference / UTR #</Label>
            <Input
              placeholder="e.g. UTR-987654"
              value={form.referenceNumber}
              onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
            />
          </div>
        </div>
        <div>
          <Label>Description / Notes *</Label>
          <Textarea
            required
            rows={2}
            placeholder="e.g. Advance milestone payment, Phase 2 settlement..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Save Payment
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export const RecordClientExpenseModal: React.FC<{
  client: ClientTarget | null;
  onClose: () => void;
}> = ({ client, onClose }) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    title: '',
    category: 'DEVELOPMENT',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    projectId: '',
    vendor: '',
    notes: '',
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-for-expense', client?.id],
    queryFn: () => projectService.list(),
    enabled: Boolean(client),
  });

  const clientProjects = projects.filter((p) => p.clientId === client?.id);

  const mutation = useMutation({
    mutationFn: () =>
      clientService.recordExpense(client!.id, {
        title: form.title,
        category: form.category,
        amount: Number(form.amount),
        expenseDate: form.expenseDate,
        projectId: form.projectId || undefined,
        vendor: form.vendor || undefined,
        notes: form.notes || undefined,
      }),
    onSuccess: () => {
      showToast('Project expense recorded', 'success');
      setForm({
        title: '',
        category: 'DEVELOPMENT',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        projectId: '',
        vendor: '',
        notes: '',
      });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['client', client?.id] });
      queryClient.invalidateQueries({ queryKey: ['client-financials', client?.id] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['finance-clients-summary'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <Modal
      open={Boolean(client)}
      onClose={onClose}
      title={`Add Project Expense — ${client?.companyName || ''}`}
      subtitle="Record development, hosting, software, hardware, or other delivery costs."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <div>
          <Label>Expense Title / Item *</Label>
          <Input
            required
            placeholder="e.g. Cloud Hosting Annual Plan, UI Contractor, Domain & SSL"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>Expense Category *</Label>
            <Select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Amount Spent (₹) *</Label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="e.g. 4500"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </div>
          <div>
            <Label>Expense Date *</Label>
            <Input
              type="date"
              required
              value={form.expenseDate}
              onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
            />
          </div>
          <div>
            <Label>Vendor / Payee</Label>
            <Input
              placeholder="e.g. AWS, Vercel, Freelancer, Dell"
              value={form.vendor}
              onChange={(e) => setForm({ ...form, vendor: e.target.value })}
            />
          </div>
        </div>
        {clientProjects.length > 0 && (
          <div>
            <Label>Linked Project (Optional)</Label>
            <Select
              value={form.projectId}
              onChange={(e) => setForm({ ...form, projectId: e.target.value })}
            >
              <option value="">General Client Project</option>
              {clientProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <Label>Description / Notes</Label>
          <Textarea
            rows={2}
            placeholder="Details about the work or cost item..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Save Expense
          </Button>
        </div>
      </form>
    </Modal>
  );
};

