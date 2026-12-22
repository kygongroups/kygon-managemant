import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Plus,
  Trash2,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  Wallet,
  CreditCard,
  Receipt,
  User,
  Phone,
  Mail,
  Briefcase,
  Globe,
  MapPin,
  Layers,
  UserPlus,
  FolderKanban,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { clientService } from '@/services/clientService';
import { projectService } from '@/services/projectService';
import {
  Button,
  Card,
  CardHeader,
  ErrorState,
  Input,
  Label,
  LoadingState,
  Modal,
  PageHeader,
  StatCard,
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  RecordClientExpenseModal,
  RecordClientPaymentModal,
} from '@/modules/clients/ClientFinancialModals';
import { formatCurrency, formatDate, formatLabel, getErrorMessage } from '@/utils/format';

export const ClientDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = hasRole('SUPER_ADMIN');
  const isClient = hasRole('CLIENT');
  const isManager = hasRole('MANAGER');
  const showFinancials = isAdmin || isClient;

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactForm, setContactForm] = useState({ name: '', role: '', email: '', phone: '', primary: false });

  const { data: client, isLoading: clientLoading, error: clientError, refetch: refetchClient } = useQuery({
    queryKey: ['client', id],
    queryFn: () => clientService.getById(id!),
    enabled: Boolean(id),
  });

  const { data: financials, isLoading: finLoading } = useQuery({
    queryKey: ['client-financials', id],
    queryFn: () => clientService.getFinancials(id!),
    enabled: Boolean(id) && showFinancials,
  });

  const { data: allProjects = [] } = useQuery({
    queryKey: ['client-projects', id],
    queryFn: () => projectService.list(),
    enabled: Boolean(id),
  });
  const clientProjects = allProjects.filter((p) => p.clientId === id);

  const visibilityMutation = useMutation({
    mutationFn: (payload: { visibleToManager?: boolean; visibleToEmployee?: boolean }) =>
      clientService.updateVisibility(id!, payload),
    onSuccess: () => {
      showToast('Client visibility updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['client', id] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const deletePaymentMutation = useMutation({
    mutationFn: (paymentId: string) => clientService.deletePayment(id!, paymentId),
    onSuccess: () => {
      showToast('Payment removed', 'success');
      queryClient.invalidateQueries({ queryKey: ['client', id] });
      queryClient.invalidateQueries({ queryKey: ['client-financials', id] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['finance-clients-summary'] });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: (expenseId: string) => clientService.deleteExpense(id!, expenseId),
    onSuccess: () => {
      showToast('Expense removed', 'success');
      queryClient.invalidateQueries({ queryKey: ['client', id] });
      queryClient.invalidateQueries({ queryKey: ['client-financials', id] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['finance-clients-summary'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const addContactMutation = useMutation({
    mutationFn: () => clientService.addContact(id!, contactForm),
    onSuccess: () => {
      showToast('Contact added', 'success');
      setContactModalOpen(false);
      setContactForm({ name: '', role: '', email: '', phone: '', primary: false });
      queryClient.invalidateQueries({ queryKey: ['client', id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  if (clientLoading || (showFinancials && finLoading)) return <LoadingState label="Loading client details..." />;
  if (clientError || !client) return <ErrorState message={getErrorMessage(clientError)} onRetry={() => refetchClient()} />;

  const isMonthly = (financials?.billingType ?? client.billingType) === 'MONTHLY';
  const metrics = financials?.metrics ?? {
    billingType: client.billingType,
    monthlyAmount: client.monthlyAmount,
    agreedAmount: client.agreedAmount ?? 0,
    currentMonthReceived: client.currentMonthReceived ?? 0,
    amountReceived: client.amountReceived ?? 0,
    remainingBalance: client.remainingBalance ?? 0,
    totalProjectCost: client.totalProjectCost ?? 0,
    expectedProfit: client.expectedProfit ?? 0,
    realizedCashPosition: client.realizedCashPosition ?? 0,
    paymentCount: client.paymentCount ?? 0,
    expenseCount: client.expenseCount ?? 0,
  };

  const payments = financials?.payments ?? [];
  const expenses = financials?.expenses ?? [];

  const planTarget = isMonthly ? (metrics.monthlyAmount ?? 0) : metrics.agreedAmount;
  const collectedBasis = isMonthly ? (metrics.currentMonthReceived ?? 0) : metrics.amountReceived;
  const collectionPct =
    planTarget > 0
      ? Math.min(100, Math.round((collectedBasis / planTarget) * 100))
      : 0;

  const expenseBreakdown = expenses.reduce<Record<string, number>>((acc, ex) => {
    acc[ex.category] = (acc[ex.category] || 0) + Number(ex.amount || 0);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/clients">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" /> Back to Clients
          </Button>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => visibilityMutation.mutate({ visibleToManager: !client.visibleToManager })}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold border transition-colors ${
                  client.visibleToManager
                    ? 'border-[#DC2626] bg-[#FEE2E2] text-[#DC2626]'
                    : 'border-[#E5E7EB] bg-white text-[#6B7280]'
                }`}
              >
                {client.visibleToManager ? 'Visible to Manager' : 'Hidden from Manager'}
              </button>
              <button
                type="button"
                onClick={() => visibilityMutation.mutate({ visibleToEmployee: !client.visibleToEmployee })}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold border transition-colors ${
                  client.visibleToEmployee
                    ? 'border-[#DC2626] bg-[#FEE2E2] text-[#DC2626]'
                    : 'border-[#E5E7EB] bg-white text-[#6B7280]'
                }`}
              >
                {client.visibleToEmployee ? 'Visible to Employee' : 'Hidden from Employee'}
              </button>
            </>
          )}
          <StatusBadge value={client.status} />
          {showFinancials && isMonthly && (
            <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
              Monthly Paid
            </span>
          )}
          {client.serviceType && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#FEE2E2] px-2.5 py-1 text-xs font-semibold text-[#DC2626]">
              <Layers className="h-3.5 w-3.5" /> {client.serviceType}
            </span>
          )}
        </div>
      </div>

      <PageHeader
        title={client.companyName}
        subtitle={`${client.clientName || 'Primary Client'} · ${client.clientWork || client.industry || 'Enterprise Client'} · Account Manager: ${client.accountManagerName || 'Unassigned'}`}
        actions={
          isAdmin && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setExpenseModalOpen(true)}>
                <Plus className="h-4 w-4" /> Add Project Expense
              </Button>
              <Button onClick={() => setPaymentModalOpen(true)}>
                <Plus className="h-4 w-4" /> Add Payment
              </Button>
            </div>
          )
        }
      />

      {showFinancials && (
        <>
          {/* 6 Primary Financial Metrics + Collection Progress */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label={isMonthly ? 'Monthly Fee' : 'Agreed Amount'}
          value={isMonthly ? `${formatCurrency(metrics.monthlyAmount ?? 0)} / mo` : formatCurrency(metrics.agreedAmount)}
          subtext={
            isMonthly
              ? `This month paid: ${formatCurrency(metrics.currentMonthReceived ?? 0)}`
              : 'Contracted project value'
          }
          icon={<IndianRupee className="h-5 w-5" />}
          accent="neutral"
        />
        <StatCard
          label="Amount Received"
          value={formatCurrency(metrics.amountReceived)}
          subtext={
            isMonthly
              ? `${metrics.paymentCount} total monthly payment${metrics.paymentCount === 1 ? '' : 's'}`
              : `${collectionPct}% collected (${metrics.paymentCount})`
          }
          icon={<CreditCard className="h-5 w-5" />}
          accent="green"
        />
        <StatCard
          label="Remaining Balance"
          value={formatCurrency(metrics.remainingBalance)}
          subtext={isMonthly ? 'Due for current month' : 'Pending client payment'}
          icon={<Receipt className="h-5 w-5" />}
          accent={metrics.remainingBalance > 0 ? 'orange' : 'green'}
        />
        <StatCard
          label="Total Project Cost"
          value={formatCurrency(metrics.totalProjectCost)}
          subtext={`${metrics.expenseCount} recorded expenses`}
          icon={<TrendingDown className="h-5 w-5" />}
          accent="red"
        />
        <StatCard
          label="Expected Profit"
          value={formatCurrency(metrics.expectedProfit)}
          subtext={isMonthly ? 'Monthly Revenue − Project Cost' : 'Agreed − Project Cost'}
          icon={<TrendingUp className="h-5 w-5" />}
          accent={metrics.expectedProfit >= 0 ? 'green' : 'red'}
        />
        <StatCard
          label="Realized Cash Position"
          value={formatCurrency(metrics.realizedCashPosition)}
          subtext="Received − Project Cost"
          icon={<Wallet className="h-5 w-5" />}
          accent={metrics.realizedCashPosition >= 0 ? 'green' : 'red'}
        />
      </div>

        {/* Collection & Expense Breakdown Bar */}
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#252525] dark:text-white">
            <span>{isMonthly ? 'Current Month Collection Progress' : 'Client Payment Collection Progress'}</span>
            <span className="text-[#DC2626]">{collectionPct}%</span>
          </div>
          <div className="mt-2.5 h-3 w-full rounded-full bg-[#F3F4F6] dark:bg-gray-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#DC2626] transition-all"
              style={{ width: `${collectionPct}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-[#6B7280]">
            <span>
              {isMonthly ? 'This Month:' : 'Received:'}{' '}
              <strong className="text-emerald-600">{formatCurrency(collectedBasis)}</strong>
            </span>
            <span>Pending: <strong className="text-amber-600">{formatCurrency(metrics.remainingBalance)}</strong></span>
            <span>
              {isMonthly ? 'Monthly Target:' : 'Agreed:'}{' '}
              <strong className="text-[#252525] dark:text-white">{formatCurrency(planTarget)}</strong>
            </span>
          </div>

          {Object.keys(expenseBreakdown).length > 0 && (
            <div className="mt-5 border-t border-[#E5E7EB] pt-4 dark:border-[#2E3038]">
              <p className="text-xs font-semibold text-[#252525] dark:text-white mb-2.5">
                Project Cost Breakdown by Category
              </p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(expenseBreakdown).map(([cat, amt]) => (
                  <div
                    key={cat}
                    className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs dark:border-[#2E3038] dark:bg-[#16171B]"
                  >
                    <span className="text-[#6B7280]">{formatLabel(cat)}: </span>
                    <span className="font-bold text-[#DC2626]">{formatCurrency(amt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
        </>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Client Profile Summary */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5 dark:border-[#2E3038]">
            <h3 className="text-sm font-semibold text-[#252525] dark:text-white">Client Profile & Details</h3>
            {(isAdmin || isManager || isClient) && (
              <Button variant="ghost" size="sm" onClick={() => setContactModalOpen(true)}>
                <UserPlus className="h-3.5 w-3.5" /> Add Contact
              </Button>
            )}
          </div>
          <div className="space-y-2 text-xs">
            <p className="flex items-center gap-2"><User className="h-3.5 w-3.5 text-[#6B7280]" /> {client.clientName || '—'}</p>
            <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-[#6B7280]" /> {client.phone || '—'}</p>
            <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-[#6B7280]" /> {client.email}</p>
            <p className="flex items-center gap-2"><Briefcase className="h-3.5 w-3.5 text-[#6B7280]" /> {client.clientWork || client.industry || '—'}</p>
            <p className="flex items-center gap-2"><Globe className="h-3.5 w-3.5 text-[#6B7280]" /> {client.website || '—'}</p>
            <p className="flex items-start gap-2"><MapPin className="h-3.5 w-3.5 text-[#6B7280] mt-0.5 shrink-0" /> {client.address || '—'}</p>
          </div>
          {client.requirements && (
            <div className="rounded-lg bg-[#F9FAFB] p-2.5 text-xs dark:bg-[#16171B]">
              <p className="text-[10px] font-semibold uppercase text-[#6B7280]">Requirements</p>
              <p className="mt-0.5 text-[#252525] dark:text-gray-200 whitespace-pre-line">{client.requirements}</p>
            </div>
          )}
          {client.contacts && client.contacts.length > 0 && (
            <div className="border-t border-[#E5E7EB] pt-3 space-y-1.5 dark:border-[#2E3038]">
              <p className="text-[10px] font-semibold uppercase text-[#6B7280]">Contacts</p>
              {client.contacts.map((ct) => (
                <p key={ct.id} className="text-xs text-[#252525] dark:text-gray-200">
                  {ct.name} {ct.role ? `· ${ct.role}` : ''} {ct.phone ? `· ${ct.phone}` : ''}
                </p>
              ))}
            </div>
          )}
        </Card>

        {/* Client Projects */}
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader
            title="Client Projects"
            subtitle={`${clientProjects.length} linked project${clientProjects.length === 1 ? '' : 's'}`}
            action={
              <Link to="/projects" className="text-xs font-semibold text-[#DC2626] hover:underline">
                View All Projects
              </Link>
            }
          />
          {clientProjects.length === 0 ? (
            <p className="px-5 py-10 text-center text-xs text-[#6B7280]">
              No projects linked to this client yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
              {clientProjects.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <FolderKanban className="h-4 w-4 text-[#DC2626] shrink-0" />
                      <Link
                        to={`/projects/${p.id}`}
                        className="font-semibold text-sm text-[#252525] hover:text-[#DC2626] dark:text-white truncate"
                      >
                        {p.code} — {p.name}
                      </Link>
                    </div>
                    {p.description && (
                      <p className="mt-1 text-xs text-[#6B7280] line-clamp-2">{p.description}</p>
                    )}
                    <p className="mt-1 text-[11px] text-[#6B7280]">
                      PM: {p.projectManagerName || 'Unassigned'} · Deadline: {formatDate(p.deadline)} · Progress: {p.progressPercent}%
                      {isAdmin && p.budget !== undefined ? ` · Budget: ${formatCurrency(p.budget)}` : ''}
                    </p>
                  </div>
                  <StatusBadge value={p.status} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {showFinancials && (
      /* Payment History & Expense History */
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader
            title="Payment History"
            subtitle={`Total received: ${formatCurrency(metrics.amountReceived)}`}
            action={
              isAdmin && (
                <Button size="sm" onClick={() => setPaymentModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Payment
                </Button>
              )
            }
          />
          {payments.length === 0 ? (
            <p className="px-5 py-10 text-center text-xs text-[#6B7280]">
              No payments recorded for this client yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                  <tr>
                    <th className="px-4 py-2.5">Date & Receipt</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    {isAdmin && <th className="px-3 py-2.5 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#252525] dark:text-white">{formatDate(p.paymentDate)}</p>
                        <p className="font-mono text-[11px] text-[#DC2626]">{p.receiptNumber}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[#252525] dark:text-gray-200">{p.notes || p.invoiceNumber || 'Client Payment'}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          {formatLabel(p.paymentMethod)}
                          {p.referenceNumber ? ` · Ref: ${p.referenceNumber}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600 whitespace-nowrap">
                        {formatCurrency(p.amount)}
                      </td>
                      {isAdmin && (
                        <td className="px-3 py-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Delete payment"
                            onClick={() => deletePaymentMutation.mutate(p.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            title="Project Expense History"
            subtitle={`Total project cost: ${formatCurrency(metrics.totalProjectCost)}`}
            action={
              isAdmin && (
                <Button variant="secondary" size="sm" onClick={() => setExpenseModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Expense
                </Button>
              )
            }
          />
          {expenses.length === 0 ? (
            <p className="px-5 py-10 text-center text-xs text-[#6B7280]">
              No project expenses recorded for this client yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                  <tr>
                    <th className="px-4 py-2.5">Date & Category</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    {isAdmin && <th className="px-3 py-2.5 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                  {expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#252525] dark:text-white">{formatDate(ex.expenseDate)}</p>
                        <div className="mt-0.5"><StatusBadge value={ex.category} /></div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#252525] dark:text-gray-200">{ex.title}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          {ex.notes || ex.vendor || ex.projectName || 'Project expense'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[#DC2626] whitespace-nowrap">
                        {formatCurrency(ex.amount)}
                      </td>
                      {isAdmin && (
                        <td className="px-3 py-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Delete expense"
                            onClick={() => deleteExpenseMutation.mutate(ex.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
                          </Button>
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

      {/* Add Payment / Expense Modals */}
      {isAdmin && (
        <>
          <RecordClientPaymentModal
            client={
              paymentModalOpen
                ? {
                    id: client.id,
                    companyName: client.companyName,
                    remainingBalance: metrics.remainingBalance,
                  }
                : null
            }
            onClose={() => setPaymentModalOpen(false)}
          />

          <RecordClientExpenseModal
            client={
              expenseModalOpen
                ? {
                    id: client.id,
                    companyName: client.companyName,
                  }
                : null
            }
            onClose={() => setExpenseModalOpen(false)}
          />
        </>
      )}

      {/* Add Contact Modal */}
      <Modal
        open={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
        title={`Add Contact — ${client.companyName}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addContactMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Contact Name *</Label>
            <Input required value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Role / Title</Label>
              <Input value={contactForm.role} onChange={(e) => setContactForm({ ...contactForm, role: e.target.value })} />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Email</Label>
            <Input type="email" value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setContactModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={addContactMutation.isPending}>Add Contact</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

