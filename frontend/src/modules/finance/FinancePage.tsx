import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Receipt,
  CreditCard,
  TrendingDown,
  TrendingUp,
  IndianRupee,
  Wallet,
  Trash2,
  Printer,
  Eye,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { financeService } from '@/services/financeService';
import { clientService } from '@/services/clientService';
import { projectService } from '@/services/projectService';
import { departmentService } from '@/services/departmentService';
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
  StatCard,
  Textarea,
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  EXPENSE_CATEGORIES,
  RecordClientExpenseModal,
  RecordClientPaymentModal,
} from '@/modules/clients/ClientFinancialModals';
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/format';
import type { ClientFinancialOverviewRow, Invoice } from '@/types';

export const FinancePage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = hasRole('SUPER_ADMIN');

  const [tab, setTab] = useState<'clients' | 'invoices' | 'payments' | 'expenses'>(
    isAdmin ? 'clients' : 'invoices'
  );
  const [statusFilter, setStatusFilter] = useState('');
  const [invoiceModal, setInvoiceModal] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<Invoice | null>(null);
  const [expenseModal, setExpenseModal] = useState(false);
  const [quickPayClient, setQuickPayClient] = useState<ClientFinancialOverviewRow | null>(null);
  const [quickExpenseClient, setQuickExpenseClient] = useState<ClientFinancialOverviewRow | null>(null);

  const [invoiceForm, setInvoiceForm] = useState({
    clientId: '',
    projectId: '',
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    taxAmount: '0',
    discountAmount: '0',
    notes: '',
    items: [{ description: '', quantity: '1', unitPrice: '0' }],
  });

  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'BANK_TRANSFER',
    referenceNumber: '',
    notes: '',
  });

  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: 'DEVELOPMENT',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    clientId: '',
    projectId: '',
    departmentId: '',
    vendor: '',
    notes: '',
  });

  const { data: summary } = useQuery({
    queryKey: ['finance-summary'],
    queryFn: financeService.summary,
    enabled: isAdmin,
  });

  const { data: clientPortfolio = [] } = useQuery({
    queryKey: ['finance-clients-summary'],
    queryFn: financeService.clientPortfolioSummary,
    enabled: isAdmin,
  });

  const { data: invoices = [], isLoading, error, refetch } = useQuery({
    queryKey: ['invoices', statusFilter],
    queryFn: () => financeService.listInvoices({ status: statusFilter || undefined }),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['payments'],
    queryFn: financeService.listPayments,
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ['expenses'],
    queryFn: () => financeService.listExpenses(),
    enabled: isAdmin,
  });

  const { data: invoiceDetail } = useQuery({
    queryKey: ['invoice-detail', selectedInvoiceId],
    queryFn: () => financeService.getInvoice(selectedInvoiceId!),
    enabled: Boolean(selectedInvoiceId),
  });

  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientService.list(),
    enabled: isAdmin,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectService.list(),
    enabled: isAdmin,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: departmentService.list,
    enabled: isAdmin,
  });

  const createInvoiceMutation = useMutation({
    mutationFn: () =>
      financeService.createInvoice({
        clientId: invoiceForm.clientId,
        projectId: invoiceForm.projectId || undefined,
        invoiceDate: invoiceForm.invoiceDate,
        dueDate: invoiceForm.dueDate,
        taxAmount: Number(invoiceForm.taxAmount || 0),
        discountAmount: Number(invoiceForm.discountAmount || 0),
        notes: invoiceForm.notes || undefined,
        items: invoiceForm.items.map((it) => ({
          description: it.description,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitPrice),
        })),
      }),
    onSuccess: () => {
      showToast('Invoice created', 'success');
      setInvoiceModal(false);
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['finance-clients-summary'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const recordPaymentMutation = useMutation({
    mutationFn: () =>
      financeService.recordPayment(paymentModalInvoice!.id, {
        amount: Number(paymentForm.amount),
        paymentDate: paymentForm.paymentDate,
        paymentMethod: paymentForm.paymentMethod,
        referenceNumber: paymentForm.referenceNumber || undefined,
        notes: paymentForm.notes || undefined,
      }),
    onSuccess: () => {
      showToast('Payment recorded & receipt issued', 'success');
      setPaymentModalInvoice(null);
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['finance-clients-summary'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      if (selectedInvoiceId) queryClient.invalidateQueries({ queryKey: ['invoice-detail', selectedInvoiceId] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const createExpenseMutation = useMutation({
    mutationFn: () =>
      financeService.createExpense({
        ...expenseForm,
        amount: Number(expenseForm.amount),
        clientId: expenseForm.clientId || undefined,
        projectId: expenseForm.projectId || undefined,
        departmentId: expenseForm.departmentId || undefined,
      }),
    onSuccess: () => {
      showToast('Expense recorded', 'success');
      setExpenseModal(false);
      setExpenseForm({
        title: '',
        category: 'DEVELOPMENT',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        clientId: '',
        projectId: '',
        departmentId: '',
        vendor: '',
        notes: '',
      });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['finance-clients-summary'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const subtotalPreview = invoiceForm.items.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unitPrice || 0),
    0
  );
  const totalPreview = Math.max(
    0,
    subtotalPreview + Number(invoiceForm.taxAmount || 0) - Number(invoiceForm.discountAmount || 0)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance Dashboard"
        subtitle={
          isAdmin
            ? 'Client profitability, payments received, project costs, invoices, and cash position.'
            : 'View your invoices, balances, and payment receipts.'
        }
        actions={
          isAdmin && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setExpenseModal(true)}>
                <Plus className="h-4 w-4" /> Record Expense
              </Button>
              <Button onClick={() => setInvoiceModal(true)}>
                <Plus className="h-4 w-4" /> Create Invoice
              </Button>
            </div>
          )
        }
      />

      {isAdmin && summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Total Agreed"
            value={formatCurrency(summary.totalAgreedAmount)}
            subtext={
              (summary.monthlyRecurringTotal ?? 0) > 0
                ? `+ MRR: ${formatCurrency(summary.monthlyRecurringTotal ?? 0)}/mo`
                : `Invoiced: ${formatCurrency(summary.totalInvoiced)}`
            }
            icon={<Receipt className="h-5 w-5" />}
            accent="neutral"
          />
          <StatCard
            label="Total Received"
            value={formatCurrency(summary.totalCollected)}
            subtext={`${payments.length} payment(s)`}
            icon={<IndianRupee className="h-5 w-5" />}
            accent="green"
          />
          <StatCard
            label="Pending Balance"
            value={formatCurrency(summary.totalRemainingBalance)}
            subtext={`Overdue Inv: ${summary.overdueCount}`}
            icon={<CreditCard className="h-5 w-5" />}
            accent={summary.totalRemainingBalance > 0 ? 'orange' : 'green'}
          />
          <StatCard
            label="Project & Org Costs"
            value={formatCurrency(summary.totalExpenses)}
            subtext={`${expenses.length} expense(s)`}
            icon={<TrendingDown className="h-5 w-5" />}
            accent="red"
          />
          <StatCard
            label="Expected Profit"
            value={formatCurrency(summary.totalExpectedProfit)}
            subtext="Agreed − Total Costs"
            icon={<TrendingUp className="h-5 w-5" />}
            accent={summary.totalExpectedProfit >= 0 ? 'green' : 'red'}
          />
          <StatCard
            label="Realized Cash"
            value={formatCurrency(summary.netCashFlow)}
            subtext="Received − Total Costs"
            icon={<Wallet className="h-5 w-5" />}
            accent={summary.netCashFlow >= 0 ? 'green' : 'red'}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-lg border border-[#E5E7EB] bg-white p-0.5 dark:border-[#2E3038] dark:bg-[#1D1E22]">
          {isAdmin && (
            <button
              onClick={() => setTab('clients')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${tab === 'clients' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'}`}
            >
              Client Financials ({clientPortfolio.length})
            </button>
          )}
          <button
            onClick={() => setTab('invoices')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${tab === 'invoices' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'}`}
          >
            Invoices ({invoices.length})
          </button>
          <button
            onClick={() => setTab('payments')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${tab === 'payments' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'}`}
          >
            Payments & Receipts ({payments.length})
          </button>
          {isAdmin && (
            <button
              onClick={() => setTab('expenses')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${tab === 'expenses' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'}`}
            >
              Expenses ({expenses.length})
            </button>
          )}
        </div>

        {tab === 'invoices' && (
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
            <option value="">All Payment Statuses</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="PAID">Paid</option>
            <option value="OVERDUE">Overdue</option>
          </Select>
        )}
      </div>

      {isLoading ? (
        <LoadingState label="Loading financial records..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : tab === 'clients' && isAdmin ? (
        clientPortfolio.length === 0 ? (
          <EmptyState title="No client records yet" description="Register clients to track agreements, payments, and project costs." />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                  <tr>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3 text-right">Agreed</th>
                    <th className="px-4 py-3 text-right">Received</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3 text-right">Project Cost</th>
                    <th className="px-4 py-3 text-right">Exp. Profit</th>
                    <th className="px-4 py-3 text-right">Cash Pos.</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                  {clientPortfolio.map((row) => (
                    <tr key={row.clientId} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                      <td className="px-4 py-3">
                        <Link
                          to={`/clients/${row.clientId}`}
                          className="font-semibold text-[#252525] hover:text-[#DC2626] dark:text-white"
                        >
                          {row.companyName}
                        </Link>
                        <p className="text-xs text-[#6B7280]">
                          {row.clientName || row.serviceType || '—'} · {row.paymentCount} pay · {row.expenseCount} exp
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-semibold whitespace-nowrap">
                        {row.billingType === 'MONTHLY'
                          ? `${formatCurrency(row.monthlyAmount ?? 0)} / mo`
                          : formatCurrency(row.agreedAmount)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-semibold text-emerald-600 whitespace-nowrap">
                        {formatCurrency(row.amountReceived)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-semibold text-amber-600 whitespace-nowrap">
                        {formatCurrency(row.remainingBalance)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-semibold text-[#DC2626] whitespace-nowrap">
                        {formatCurrency(row.totalProjectCost)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right text-xs font-bold whitespace-nowrap ${
                          row.expectedProfit >= 0 ? 'text-emerald-600' : 'text-[#991B1B]'
                        }`}
                      >
                        {formatCurrency(row.expectedProfit)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right text-xs font-bold whitespace-nowrap ${
                          row.realizedCashPosition >= 0 ? 'text-emerald-600' : 'text-[#991B1B]'
                        }`}
                      >
                        {formatCurrency(row.realizedCashPosition)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Link to={`/clients/${row.clientId}`}>
                            <Button variant="ghost" size="sm" title="View client ledger">
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Button variant="secondary" size="sm" onClick={() => setQuickPayClient(row)}>
                            + Pay
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => setQuickExpenseClient(row)}>
                            + Cost
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : tab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState title="No invoices found" description="Create an invoice or adjust payment status filter." />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Client & Project</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Paid</th>
                    <th className="px-4 py-3">Outstanding</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#DC2626]">{inv.invoiceNumber}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#252525] dark:text-white">{inv.clientName}</p>
                        <p className="text-xs text-[#6B7280]">{inv.projectName || 'General Billing'}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#6B7280]">{formatDate(inv.dueDate)}</td>
                      <td className="px-4 py-3 font-semibold">{formatCurrency(inv.totalAmount)}</td>
                      <td className="px-4 py-3 text-emerald-600 font-medium">{formatCurrency(inv.paidAmount)}</td>
                      <td className="px-4 py-3 font-semibold">{formatCurrency(inv.outstandingAmount)}</td>
                      <td className="px-4 py-3"><StatusBadge value={inv.paymentStatus} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button variant="secondary" size="sm" onClick={() => setSelectedInvoiceId(inv.id)}>View</Button>
                          {isAdmin && inv.outstandingAmount > 0 && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setPaymentModalInvoice(inv);
                                setPaymentForm({
                                  amount: String(inv.outstandingAmount),
                                  paymentDate: new Date().toISOString().slice(0, 10),
                                  paymentMethod: 'BANK_TRANSFER',
                                  referenceNumber: '',
                                  notes: '',
                                });
                              }}
                            >
                              Pay
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : tab === 'payments' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Reference / Description</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#DC2626]">{p.receiptNumber}</td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {p.clientId ? (
                        <Link to={`/clients/${p.clientId}`} className="hover:text-[#DC2626]">
                          {p.clientName || 'Client'}
                        </Link>
                      ) : (
                        p.clientName || '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">
                      <span className="font-medium text-[#252525] dark:text-gray-200">
                        {p.notes || p.invoiceNumber || 'Direct Client Payment'}
                      </span>
                      {p.invoiceNumber && p.notes && <span className="block text-[11px]">{p.invoiceNumber}</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{formatDate(p.paymentDate)}</td>
                    <td className="px-4 py-3 text-xs">{p.paymentMethod}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-600">{formatCurrency(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Title & Description</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Client / Project / Dept</th>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#252525] dark:text-white">{ex.title}</p>
                      {ex.notes && <p className="text-xs text-[#6B7280]">{ex.notes}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs"><StatusBadge value={ex.category} /></td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">
                      {ex.clientName || ex.projectName || ex.departmentName || 'Company-Wide'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{ex.vendor || '—'}</td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{formatDate(ex.expenseDate)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#DC2626]">{formatCurrency(ex.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Invoice Modal */}
      <Modal open={invoiceModal} onClose={() => setInvoiceModal(false)} title="Create Invoice" maxWidth="max-w-2xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createInvoiceMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Client *</Label>
              <Select required value={invoiceForm.clientId} onChange={(e) => setInvoiceForm({ ...invoiceForm, clientId: e.target.value })}>
                <option value="">Select client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Project (Optional)</Label>
              <Select value={invoiceForm.projectId} onChange={(e) => setInvoiceForm({ ...invoiceForm, projectId: e.target.value })}>
                <option value="">General Billing</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Invoice Date *</Label>
              <Input type="date" required value={invoiceForm.invoiceDate} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoiceDate: e.target.value })} />
            </div>
            <div>
              <Label>Due Date *</Label>
              <Input type="date" required value={invoiceForm.dueDate} onChange={(e) => setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="mb-0">Line Items *</Label>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setInvoiceForm({
                    ...invoiceForm,
                    items: [...invoiceForm.items, { description: '', quantity: '1', unitPrice: '0' }],
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </Button>
            </div>
            <div className="space-y-2">
              {invoiceForm.items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <Input
                    required
                    placeholder="Item description"
                    className="col-span-6"
                    value={item.description}
                    onChange={(e) => {
                      const next = [...invoiceForm.items];
                      next[idx].description = e.target.value;
                      setInvoiceForm({ ...invoiceForm, items: next });
                    }}
                  />
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    className="col-span-2"
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...invoiceForm.items];
                      next[idx].quantity = e.target.value;
                      setInvoiceForm({ ...invoiceForm, items: next });
                    }}
                  />
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    className="col-span-3"
                    value={item.unitPrice}
                    onChange={(e) => {
                      const next = [...invoiceForm.items];
                      next[idx].unitPrice = e.target.value;
                      setInvoiceForm({ ...invoiceForm, items: next });
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="col-span-1"
                    disabled={invoiceForm.items.length === 1}
                    onClick={() =>
                      setInvoiceForm({
                        ...invoiceForm,
                        items: invoiceForm.items.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4 text-[#991B1B]" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Tax Amount</Label>
              <Input type="number" step="0.01" value={invoiceForm.taxAmount} onChange={(e) => setInvoiceForm({ ...invoiceForm, taxAmount: e.target.value })} />
            </div>
            <div>
              <Label>Discount Amount</Label>
              <Input type="number" step="0.01" value={invoiceForm.discountAmount} onChange={(e) => setInvoiceForm({ ...invoiceForm, discountAmount: e.target.value })} />
            </div>
          </div>

          <div className="rounded-lg bg-[#F9FAFB] p-3 text-right text-xs space-y-1 dark:bg-[#16171B]">
            <p>Subtotal: <span className="font-semibold">{formatCurrency(subtotalPreview)}</span></p>
            <p className="text-sm font-bold text-[#DC2626]">Total: {formatCurrency(totalPreview)}</p>
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea value={invoiceForm.notes} onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })} />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setInvoiceModal(false)}>Cancel</Button>
            <Button type="submit" loading={createInvoiceMutation.isPending}>Issue Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Record Invoice Payment Modal */}
      <Modal
        open={Boolean(paymentModalInvoice)}
        onClose={() => setPaymentModalInvoice(null)}
        title={`Record Payment — ${paymentModalInvoice?.invoiceNumber}`}
        subtitle={`Outstanding balance: ${formatCurrency(paymentModalInvoice?.outstandingAmount)}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            recordPaymentMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Payment Amount *</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                max={paymentModalInvoice?.outstandingAmount}
                required
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
              />
            </div>
            <div>
              <Label>Payment Date *</Label>
              <Input type="date" required value={paymentForm.paymentDate} onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })} />
            </div>
            <div>
              <Label>Method</Label>
              <Select value={paymentForm.paymentMethod} onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="WIRE_TRANSFER">Wire Transfer</option>
                <option value="CARD">Card</option>
                <option value="ACH">ACH</option>
              </Select>
            </div>
            <div>
              <Label>Reference #</Label>
              <Input value={paymentForm.referenceNumber} onChange={(e) => setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Description / Notes</Label>
            <Textarea rows={2} value={paymentForm.notes} onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPaymentModalInvoice(null)}>Cancel</Button>
            <Button type="submit" loading={recordPaymentMutation.isPending}>Confirm Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Record Expense Modal */}
      <Modal open={expenseModal} onClose={() => setExpenseModal(false)} title="Record Expense">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createExpenseMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Title *</Label>
            <Input required value={expenseForm.title} onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category *</Label>
              <Select value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>{cat.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Amount *</Label>
              <Input type="number" step="0.01" min="0.01" required value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })} />
            </div>
            <div>
              <Label>Date *</Label>
              <Input type="date" required value={expenseForm.expenseDate} onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })} />
            </div>
            <div>
              <Label>Vendor</Label>
              <Input value={expenseForm.vendor} onChange={(e) => setExpenseForm({ ...expenseForm, vendor: e.target.value })} />
            </div>
            <div>
              <Label>Client (Optional)</Label>
              <Select value={expenseForm.clientId} onChange={(e) => setExpenseForm({ ...expenseForm, clientId: e.target.value })}>
                <option value="">None (General)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Project (Optional)</Label>
              <Select value={expenseForm.projectId} onChange={(e) => setExpenseForm({ ...expenseForm, projectId: e.target.value })}>
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label>Department (Optional)</Label>
            <Select value={expenseForm.departmentId} onChange={(e) => setExpenseForm({ ...expenseForm, departmentId: e.target.value })}>
              <option value="">None</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Description / Notes</Label>
            <Textarea rows={2} value={expenseForm.notes} onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setExpenseModal(false)}>Cancel</Button>
            <Button type="submit" loading={createExpenseMutation.isPending}>Save Expense</Button>
          </div>
        </form>
      </Modal>

      {/* Invoice Detail / Print Modal */}
      <Modal
        open={Boolean(selectedInvoiceId)}
        onClose={() => setSelectedInvoiceId(null)}
        title={invoiceDetail ? `Invoice ${invoiceDetail.invoice.invoiceNumber}` : 'Invoice Details'}
        maxWidth="max-w-2xl"
      >
        {invoiceDetail ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3 dark:border-[#2E3038]">
              <div>
                <p className="text-sm font-bold">{invoiceDetail.invoice.clientName}</p>
                <p className="text-xs text-[#6B7280]">
                  Issued {formatDate(invoiceDetail.invoice.invoiceDate)} · Due {formatDate(invoiceDetail.invoice.dueDate)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge value={invoiceDetail.invoice.paymentStatus} />
                <Button variant="secondary" size="sm" onClick={() => window.print()} className="no-print">
                  <Printer className="h-3.5 w-3.5" /> Print / PDF
                </Button>
              </div>
            </div>

            <table className="w-full text-xs">
              <thead className="border-b border-[#E5E7EB] text-[#6B7280]">
                <tr>
                  <th className="py-2 text-left">Description</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Unit Price</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {invoiceDetail.items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2">{it.description}</td>
                    <td className="py-2 text-right">{it.quantity}</td>
                    <td className="py-2 text-right">{formatCurrency(it.unitPrice)}</td>
                    <td className="py-2 text-right font-semibold">{formatCurrency(it.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="rounded-lg bg-[#F9FAFB] p-3 text-right text-xs space-y-1 dark:bg-[#16171B]">
              <p>Subtotal: {formatCurrency(invoiceDetail.invoice.subtotal)}</p>
              <p>Tax: {formatCurrency(invoiceDetail.invoice.taxAmount)}</p>
              <p>Discount: -{formatCurrency(invoiceDetail.invoice.discountAmount)}</p>
              <p className="text-sm font-bold text-[#252525] dark:text-white">Total: {formatCurrency(invoiceDetail.invoice.totalAmount)}</p>
              <p className="text-emerald-600 font-semibold">Paid: {formatCurrency(invoiceDetail.invoice.paidAmount)}</p>
              <p className="text-[#DC2626] font-bold">Outstanding: {formatCurrency(invoiceDetail.invoice.outstandingAmount)}</p>
            </div>
          </div>
        ) : (
          <LoadingState label="Loading invoice..." />
        )}
      </Modal>

      {/* Quick Client Payment & Project Expense Modals from Finance Ledger */}
      <RecordClientPaymentModal
        client={
          quickPayClient
            ? {
                id: quickPayClient.clientId,
                companyName: quickPayClient.companyName,
                remainingBalance: quickPayClient.remainingBalance,
              }
            : null
        }
        onClose={() => setQuickPayClient(null)}
      />
      <RecordClientExpenseModal
        client={
          quickExpenseClient
            ? {
                id: quickExpenseClient.clientId,
                companyName: quickExpenseClient.companyName,
              }
            : null
        }
        onClose={() => setQuickExpenseClient(null)}
      />
    </div>
  );
};
