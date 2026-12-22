import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Phone,
  Mail,
  Globe,
  UserPlus,
  User,
  Briefcase,
  MapPin,
  Layers,
  Eye,
  IndianRupee,
  TrendingDown,
  TrendingUp,
  Wallet,
  CreditCard,
  Receipt,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { clientService } from '@/services/clientService';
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
  StatCard,
  Textarea,
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  RecordClientExpenseModal,
  RecordClientPaymentModal,
} from '@/modules/clients/ClientFinancialModals';
import { formatCurrency, getErrorMessage } from '@/utils/format';
import type { Client } from '@/types';

const SERVICE_TYPES = [
  'Website',
  'Static Website',
  'Dynamic Website',
  'SaaS',
  'Software',
  'Mobile App',
  'E-Commerce',
  'UI/UX Design',
  'Digital Marketing',
  'Other',
];

export const ClientsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isClient = hasRole('CLIENT');
  const isAdmin = hasRole('SUPER_ADMIN');
  const showFinancials = isAdmin || isClient;
  const canManage = isAdmin;

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [viewing, setViewing] = useState<Client | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<Client | null>(null);
  const [expenseTarget, setExpenseTarget] = useState<Client | null>(null);
  const [contactModalClient, setContactModalClient] = useState<Client | null>(null);
  const [contactForm, setContactForm] = useState({ name: '', role: '', email: '', phone: '', primary: false });

  const [form, setForm] = useState({
    clientName: '',
    companyName: '',
    clientWork: '',
    serviceType: 'Website',
    billingType: 'ONE_TIME' as 'ONE_TIME' | 'MONTHLY',
    agreedAmount: '',
    monthlyAmount: '',
    industry: '',
    email: '',
    phone: '',
    website: '',
    address: '',
    accountManagerId: '',
    requirements: '',
    status: 'ACTIVE',
    visibleToManager: false,
    visibleToEmployee: false,
  });

  const { data: clients = [], isLoading, error, refetch } = useQuery({
    queryKey: ['clients', search],
    queryFn: () => clientService.list(search || undefined),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees-compact'],
    queryFn: employeeService.listCompact,
    enabled: canManage,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const isMonthly = form.billingType === 'MONTHLY';
      const parsedAgreed = !isMonthly && form.agreedAmount.trim() !== '' ? Number(form.agreedAmount) : undefined;
      const parsedMonthly = isMonthly && form.monthlyAmount.trim() !== '' ? Number(form.monthlyAmount) : undefined;
      const payload = {
        clientName: form.clientName || undefined,
        companyName: form.companyName,
        clientWork: form.clientWork || undefined,
        serviceType: form.serviceType || undefined,
        billingType: form.billingType,
        agreedAmount: parsedAgreed !== undefined && !Number.isNaN(parsedAgreed) ? parsedAgreed : undefined,
        monthlyAmount: parsedMonthly !== undefined && !Number.isNaN(parsedMonthly) ? parsedMonthly : undefined,
        industry: form.industry || undefined,
        email: form.email,
        phone: form.phone || undefined,
        website: form.website || undefined,
        address: form.address || undefined,
        accountManagerId: form.accountManagerId || undefined,
        requirements: form.requirements || undefined,
        status: form.status,
        visibleToManager: form.visibleToManager,
        visibleToEmployee: form.visibleToEmployee,
        createPortalUser: false,
      };
      return editing ? clientService.update(editing.id, payload) : clientService.create(payload);
    },
    onSuccess: () => {
      showToast(editing ? 'Client updated' : 'Client registered', 'success');
      setModalOpen(false);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['finance-clients-summary'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const addContactMutation = useMutation({
    mutationFn: () => clientService.addContact(contactModalClient!.id, contactForm),
    onSuccess: () => {
      showToast('Contact added', 'success');
      setContactModalClient(null);
      setContactForm({ name: '', role: '', email: '', phone: '', primary: false });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const visibilityMutation = useMutation({
    mutationFn: ({ id, visibleToManager, visibleToEmployee }: { id: string; visibleToManager?: boolean; visibleToEmployee?: boolean }) =>
      clientService.updateVisibility(id, { visibleToManager, visibleToEmployee }),
    onSuccess: () => {
      showToast('Client visibility updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      clientName: '',
      companyName: '',
      clientWork: '',
      serviceType: 'Website',
      billingType: 'ONE_TIME',
      agreedAmount: '',
      monthlyAmount: '',
      industry: '',
      email: '',
      phone: '',
      website: '',
      address: '',
      accountManagerId: '',
      requirements: '',
      status: 'ACTIVE',
      visibleToManager: false,
      visibleToEmployee: false,
    });
    setModalOpen(true);
  };

  const openEdit = (c: Client) => {
    setEditing(c);
    setForm({
      clientName: c.clientName || '',
      companyName: c.companyName,
      clientWork: c.clientWork || '',
      serviceType: c.serviceType || 'Website',
      billingType: c.billingType === 'MONTHLY' ? 'MONTHLY' : 'ONE_TIME',
      agreedAmount: c.agreedAmount !== undefined && c.agreedAmount !== null ? String(c.agreedAmount) : '',
      monthlyAmount: c.monthlyAmount !== undefined && c.monthlyAmount !== null ? String(c.monthlyAmount) : '',
      industry: c.industry || '',
      email: c.email,
      phone: c.phone || '',
      website: c.website || '',
      address: c.address || '',
      accountManagerId: c.accountManagerId || '',
      requirements: c.requirements || '',
      status: c.status,
      visibleToManager: Boolean(c.visibleToManager),
      visibleToEmployee: Boolean(c.visibleToEmployee),
    });
    setModalOpen(true);
  };

  const totals = clients.reduce(
    (acc, c) => ({
      agreed: acc.agreed + (c.billingType === 'MONTHLY' ? 0 : Number(c.agreedAmount ?? 0)),
      monthlyRecurring: acc.monthlyRecurring + (c.billingType === 'MONTHLY' && c.status === 'ACTIVE' ? Number(c.monthlyAmount ?? 0) : 0),
      received: acc.received + Number(c.amountReceived ?? 0),
      balance: acc.balance + Number(c.remainingBalance ?? 0),
      cost: acc.cost + Number(c.totalProjectCost ?? 0),
      profit: acc.profit + Number(c.expectedProfit ?? 0),
      cash: acc.cash + Number(c.realizedCashPosition ?? 0),
    }),
    { agreed: 0, monthlyRecurring: 0, received: 0, balance: 0, cost: 0, profit: 0, cash: 0 }
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          isClient
            ? 'Company Profile & Financials'
            : showFinancials
              ? 'Clients & Project Financials'
              : 'Shared Clients'
        }
        subtitle={
          isClient
            ? 'View your account details, project payments, expenses, and requirements.'
            : showFinancials
              ? 'Track client agreements, payments received, pending balances, project expenses, and visibility.'
              : 'View client and project details shared by Admin.'
        }
        actions={
          canManage && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Register Client
            </Button>
          )
        }
      />

      {showFinancials && clients.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            label="Agreed Amount"
            value={formatCurrency(totals.agreed)}
            subtext={
              totals.monthlyRecurring > 0
                ? `+ Monthly: ${formatCurrency(totals.monthlyRecurring)}/mo`
                : `${clients.length} client${clients.length === 1 ? '' : 's'}`
            }
            icon={<IndianRupee className="h-5 w-5" />}
            accent="neutral"
          />
          <StatCard
            label="Amount Received"
            value={formatCurrency(totals.received)}
            icon={<CreditCard className="h-5 w-5" />}
            accent="green"
          />
          <StatCard
            label="Remaining Balance"
            value={formatCurrency(totals.balance)}
            icon={<Receipt className="h-5 w-5" />}
            accent={totals.balance > 0 ? 'orange' : 'green'}
          />
          <StatCard
            label="Total Project Cost"
            value={formatCurrency(totals.cost)}
            icon={<TrendingDown className="h-5 w-5" />}
            accent="red"
          />
          <StatCard
            label="Expected Profit"
            value={formatCurrency(totals.profit)}
            subtext="Agreed − Project Cost"
            icon={<TrendingUp className="h-5 w-5" />}
            accent={totals.profit >= 0 ? 'green' : 'red'}
          />
          <StatCard
            label="Realized Cash"
            value={formatCurrency(totals.cash)}
            subtext="Received − Project Cost"
            icon={<Wallet className="h-5 w-5" />}
            accent={totals.cash >= 0 ? 'green' : 'red'}
          />
        </div>
      )}

      {!isClient && (
        <Card className="p-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
            <Input
              placeholder="Search by client name, company, mobile, work, or service..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </Card>
      )}

      {isLoading ? (
        <LoadingState label="Loading client records..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : clients.length === 0 ? (
        <EmptyState
          title={showFinancials ? 'No clients found' : 'No shared clients available'}
          description={
            showFinancials
              ? 'Register a client or convert a qualified CRM lead.'
              : 'Admin has not marked any clients as visible to your role yet.'
          }
          action={
            canManage ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Register Client
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Client</th>
                  <th className="px-3 py-3 whitespace-nowrap">Service & Mobile</th>
                  {!showFinancials && <th className="px-3 py-3 whitespace-nowrap">Work & Industry</th>}
                  {!showFinancials && <th className="px-3 py-3 whitespace-nowrap">Account Manager</th>}
                  {showFinancials && (
                    <>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Agreed / Plan</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Received</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Balance</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Cost</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Exp. Profit</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Cash Pos.</th>
                    </>
                  )}
                  {isAdmin && <th className="px-3 py-3 whitespace-nowrap">Visibility</th>}
                  <th className="px-3 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {clients.map((c) => {
                  const agreed = Number(c.agreedAmount ?? 0);
                  const received = Number(c.amountReceived ?? 0);
                  const balance = Number(c.remainingBalance ?? 0);
                  const cost = Number(c.totalProjectCost ?? 0);
                  const profit = Number(c.expectedProfit ?? 0);
                  const cash = Number(c.realizedCashPosition ?? 0);

                  return (
                    <tr key={c.id} className="align-middle hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                      <td className="px-4 py-3 min-w-[155px]">
                        <Link
                          to={`/clients/${c.id}`}
                          className="block font-semibold leading-snug text-[#252525] hover:text-[#DC2626] dark:text-white"
                        >
                          {c.companyName}
                        </Link>
                        <span className="text-xs text-[#6B7280]">
                          {c.clientName || c.email}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs min-w-[135px]">
                        <div className="flex flex-wrap items-center gap-1">
                          {c.serviceType ? (
                            <span className="inline-flex items-center whitespace-nowrap rounded-md bg-[#FEE2E2]/70 px-2 py-0.5 font-semibold text-[#DC2626]">
                              {c.serviceType}
                            </span>
                          ) : (
                            <span className="text-[#6B7280]">—</span>
                          )}
                          {showFinancials && c.billingType === 'MONTHLY' && (
                            <span className="inline-flex items-center whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                              Monthly Paid
                            </span>
                          )}
                        </div>
                        <p className="mt-1 whitespace-nowrap text-[#6B7280] tabular-nums">{c.phone || '—'}</p>
                      </td>
                      {!showFinancials && (
                        <td className="px-3 py-3 text-xs text-[#6B7280]">
                          <p className="font-medium text-[#252525] dark:text-gray-200">{c.clientWork || '—'}</p>
                          <p>{c.industry || '—'}</p>
                        </td>
                      )}
                      {!showFinancials && (
                        <td className="px-3 py-3 text-xs text-[#6B7280] whitespace-nowrap">
                          {c.accountManagerName || 'Unassigned'}
                        </td>
                      )}
                      {showFinancials && (
                        <>
                          <td className="px-3 py-3 text-right text-xs font-semibold text-[#252525] dark:text-white whitespace-nowrap tabular-nums">
                            {c.billingType === 'MONTHLY'
                              ? `${formatCurrency(c.monthlyAmount ?? 0)} / mo`
                              : c.agreedAmount !== undefined && c.agreedAmount !== null
                                ? formatCurrency(agreed)
                                : '—'}
                          </td>
                          <td className="px-3 py-3 text-right text-xs font-semibold text-emerald-600 whitespace-nowrap tabular-nums">
                            {formatCurrency(received)}
                          </td>
                          <td className="px-3 py-3 text-right text-xs font-semibold text-amber-600 whitespace-nowrap tabular-nums">
                            {formatCurrency(balance)}
                          </td>
                          <td className="px-3 py-3 text-right text-xs font-semibold text-[#DC2626] whitespace-nowrap tabular-nums">
                            {formatCurrency(cost)}
                          </td>
                          <td
                            className={`px-3 py-3 text-right text-xs font-bold whitespace-nowrap tabular-nums ${
                              profit >= 0 ? 'text-emerald-600' : 'text-[#991B1B]'
                            }`}
                          >
                            {formatCurrency(profit)}
                          </td>
                          <td
                            className={`px-3 py-3 text-right text-xs font-bold whitespace-nowrap tabular-nums ${
                              cash >= 0 ? 'text-emerald-600' : 'text-[#991B1B]'
                            }`}
                          >
                            {formatCurrency(cash)}
                          </td>
                        </>
                      )}
                      {isAdmin && (
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Toggle visibility to Manager"
                              onClick={() =>
                                visibilityMutation.mutate({
                                  id: c.id,
                                  visibleToManager: !c.visibleToManager,
                                })
                              }
                              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border transition-colors ${
                                c.visibleToManager
                                  ? 'border-[#DC2626] bg-[#FEE2E2] text-[#DC2626]'
                                  : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#DC2626]/40 dark:border-[#343742] dark:bg-[#16171B]'
                              }`}
                            >
                              Manager
                            </button>
                            <button
                              type="button"
                              title="Toggle visibility to Employee"
                              onClick={() =>
                                visibilityMutation.mutate({
                                  id: c.id,
                                  visibleToEmployee: !c.visibleToEmployee,
                                })
                              }
                              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border transition-colors ${
                                c.visibleToEmployee
                                  ? 'border-[#DC2626] bg-[#FEE2E2] text-[#DC2626]'
                                  : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#DC2626]/40 dark:border-[#343742] dark:bg-[#16171B]'
                              }`}
                            >
                              Employee
                            </button>
                          </div>
                        </td>
                      )}
                      <td className="px-3 py-3 whitespace-nowrap">
                        <StatusBadge value={c.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <Link to={`/clients/${c.id}`}>
                            <Button variant="ghost" size="sm" className="px-2" title="View client and project details">
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          {isAdmin && (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                className="whitespace-nowrap px-2.5"
                                title="Record client payment"
                                onClick={() => setPaymentTarget(c)}
                              >
                                + Pay
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                className="whitespace-nowrap px-2.5"
                                title="Add project expense"
                                onClick={() => setExpenseTarget(c)}
                              >
                                + Cost
                              </Button>
                            </>
                          )}
                          {(isAdmin || isClient) && (
                            <Button variant="secondary" size="sm" className="whitespace-nowrap px-2.5" onClick={() => openEdit(c)}>
                              {isClient ? 'Update' : 'Edit'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Quick View Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.companyName : 'Client Details'}
        maxWidth="max-w-2xl"
      >
        {viewing && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-100 bg-[#FEF2F2]/70 px-3.5 py-2.5 dark:border-red-900/40 dark:bg-red-950/20">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626]">
                  <Layers className="h-3.5 w-3.5" />
                  {viewing.serviceType || 'Service'}
                </span>
                <StatusBadge value={viewing.status} />
              </div>
              <Link to={`/clients/${viewing.id}`} className="text-xs font-semibold text-[#DC2626] hover:underline">
                {showFinancials ? 'Open Full Financial Ledger →' : 'Open Client & Projects →'}
              </Link>
            </div>

            {showFinancials && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-lg border border-[#E5E7EB] p-2.5 dark:border-[#2E3038]">
                  <p className="text-[#6B7280]">
                    {viewing.billingType === 'MONTHLY' ? 'Monthly Paid Plan' : 'Agreed Amount'}
                  </p>
                  <p className="mt-0.5 text-sm font-bold">
                    {viewing.billingType === 'MONTHLY'
                      ? `${formatCurrency(viewing.monthlyAmount ?? 0)} / mo`
                      : formatCurrency(viewing.agreedAmount ?? 0)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] p-2.5 dark:border-[#2E3038]">
                  <p className="text-[#6B7280]">Amount Received</p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-600">{formatCurrency(viewing.amountReceived ?? 0)}</p>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] p-2.5 dark:border-[#2E3038]">
                  <p className="text-[#6B7280]">Remaining Balance</p>
                  <p className="mt-0.5 text-sm font-bold text-amber-600">{formatCurrency(viewing.remainingBalance ?? 0)}</p>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] p-2.5 dark:border-[#2E3038]">
                  <p className="text-[#6B7280]">Total Project Cost</p>
                  <p className="mt-0.5 text-sm font-bold text-[#DC2626]">{formatCurrency(viewing.totalProjectCost ?? 0)}</p>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] p-2.5 dark:border-[#2E3038]">
                  <p className="text-[#6B7280]">Expected Profit</p>
                  <p className="mt-0.5 text-sm font-bold">{formatCurrency(viewing.expectedProfit ?? 0)}</p>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] p-2.5 dark:border-[#2E3038]">
                  <p className="text-[#6B7280]">Realized Cash</p>
                  <p className="mt-0.5 text-sm font-bold">{formatCurrency(viewing.realizedCashPosition ?? 0)}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
              <p className="flex items-center gap-1.5 text-[#252525] dark:text-gray-200">
                <User className="h-3.5 w-3.5 text-[#6B7280]" /> {viewing.clientName || '—'}
              </p>
              <p className="flex items-center gap-1.5 text-[#252525] dark:text-gray-200">
                <Phone className="h-3.5 w-3.5 text-[#6B7280]" /> {viewing.phone || '—'}
              </p>
              <p className="flex items-center gap-1.5 text-[#252525] dark:text-gray-200">
                <Mail className="h-3.5 w-3.5 text-[#6B7280]" /> {viewing.email}
              </p>
              <p className="flex items-center gap-1.5 text-[#252525] dark:text-gray-200">
                <Briefcase className="h-3.5 w-3.5 text-[#6B7280]" /> {viewing.clientWork || viewing.industry || '—'}
              </p>
              <p className="flex items-center gap-1.5 text-[#252525] dark:text-gray-200">
                <Globe className="h-3.5 w-3.5 text-[#6B7280]" /> {viewing.website || '—'}
              </p>
              <p className="flex items-center gap-1.5 text-[#252525] dark:text-gray-200">
                <MapPin className="h-3.5 w-3.5 text-[#6B7280] shrink-0" /> {viewing.address || '—'}
              </p>
            </div>

            {(isAdmin || hasRole('MANAGER') || isClient) && (
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#2E3038]">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const current = viewing;
                    setViewing(null);
                    setContactModalClient(current);
                  }}
                >
                  <UserPlus className="h-3.5 w-3.5" /> Add Contact
                </Button>
                {(isAdmin || isClient) && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const current = viewing;
                      setViewing(null);
                      openEdit(current);
                    }}
                  >
                    {isClient ? 'Update Requirements' : 'Edit Client'}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Client Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? isClient
              ? 'Update Requirements & Contact Info'
              : `Edit ${editing.companyName}`
            : 'Register New Client'
        }
        maxWidth="max-w-2xl"
      >
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          {!isClient && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label>Client Name *</Label>
                  <Input
                    required
                    autoComplete="off"
                    placeholder="e.g. Rajesh Kumar"
                    value={form.clientName}
                    onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Company / Business Name *</Label>
                  <Input
                    required
                    autoComplete="off"
                    placeholder="e.g. Sri Murugan Textiles"
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Mobile Number *</Label>
                  <Input
                    required
                    type="tel"
                    autoComplete="off"
                    placeholder="+91 98765 43210"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Email *</Label>
                  <Input
                    type="email"
                    required
                    name="client_contact_email"
                    autoComplete="off"
                    placeholder="client@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Client's Work / Job *</Label>
                  <Input
                    required
                    autoComplete="off"
                    placeholder="e.g. Business Owner, Doctor, Builder..."
                    value={form.clientWork}
                    onChange={(e) => setForm({ ...form, clientWork: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Industry / Category</Label>
                  <Input
                    autoComplete="off"
                    placeholder="e.g. Retail, Healthcare, Real Estate"
                    value={form.industry}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Project / Service Type *</Label>
                  <Select
                    required
                    value={form.serviceType}
                    onChange={(e) => setForm({ ...form, serviceType: e.target.value })}
                  >
                    {SERVICE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#252525] dark:text-gray-200">
                      {form.billingType === 'MONTHLY' ? 'Monthly Paid Amount (₹/mo)' : 'Agreed Amount (₹)'}
                    </label>
                    <div className="inline-flex rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-0.5 text-[11px] dark:border-[#343742] dark:bg-[#16171B]">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, billingType: 'ONE_TIME' })}
                        className={`rounded px-2 py-0.5 font-medium transition-colors ${
                          form.billingType === 'ONE_TIME'
                            ? 'bg-[#DC2626] text-white'
                            : 'text-[#6B7280] hover:text-[#252525] dark:hover:text-white'
                        }`}
                      >
                        Fixed
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, billingType: 'MONTHLY' })}
                        className={`rounded px-2 py-0.5 font-medium transition-colors ${
                          form.billingType === 'MONTHLY'
                            ? 'bg-[#DC2626] text-white'
                            : 'text-[#6B7280] hover:text-[#252525] dark:hover:text-white'
                        }`}
                      >
                        Monthly Paid
                      </button>
                    </div>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    autoComplete="off"
                    placeholder={form.billingType === 'MONTHLY' ? 'e.g. 5000 (monthly product fee)' : 'e.g. 25000'}
                    value={form.billingType === 'MONTHLY' ? form.monthlyAmount : form.agreedAmount}
                    onChange={(e) =>
                      setForm(
                        form.billingType === 'MONTHLY'
                          ? { ...form, monthlyAmount: e.target.value }
                          : { ...form, agreedAmount: e.target.value }
                      )
                    }
                  />
                  {form.billingType === 'MONTHLY' && (
                    <p className="mt-1 text-[11px] text-[#6B7280]">
                      Product / recurring billing — collected monthly.
                    </p>
                  )}
                </div>
                <div>
                  <Label>Website URL</Label>
                  <Input
                    autoComplete="off"
                    placeholder="https://example.com"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Account Manager</Label>
                  <Select
                    value={form.accountManagerId}
                    onChange={(e) => setForm({ ...form, accountManagerId: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Status</Label>
                  <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </Select>
                </div>
              </div>

              <div>
                <Label>Address *</Label>
                <Textarea
                  required
                  rows={2}
                  autoComplete="off"
                  placeholder="Full street address, city, state, pincode"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>

              {isAdmin && (
                <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#2E3038] dark:bg-[#16171B]">
                  <p className="text-xs font-semibold text-[#252525] dark:text-white mb-2">
                    Visibility Access (Non-financial client & project details only)
                  </p>
                  <div className="flex flex-wrap gap-5">
                    <label className="flex items-center gap-2 text-xs font-medium text-[#252525] dark:text-gray-200">
                      <input
                        type="checkbox"
                        checked={form.visibleToManager}
                        onChange={(e) => setForm({ ...form, visibleToManager: e.target.checked })}
                        className="accent-[#DC2626]"
                      />
                      Visible to Manager
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-[#252525] dark:text-gray-200">
                      <input
                        type="checkbox"
                        checked={form.visibleToEmployee}
                        onChange={(e) => setForm({ ...form, visibleToEmployee: e.target.checked })}
                        className="accent-[#DC2626]"
                      />
                      Visible to Employee
                    </label>
                  </div>
                </div>
              )}
            </>
          )}

          {isClient && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label>Phone</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <Label>Address</Label>
                <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
            </div>
          )}

          <div>
            <Label>Project Requirements / Notes</Label>
            <Textarea
              rows={3}
              placeholder="Outline goals, features, deliverables, or payment terms..."
              value={form.requirements}
              onChange={(e) => setForm({ ...form, requirements: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveMutation.isPending}>
              Save Client
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Contact Modal */}
      <Modal
        open={Boolean(contactModalClient)}
        onClose={() => setContactModalClient(null)}
        title={`Add Contact — ${contactModalClient?.companyName}`}
      >
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            addContactMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Contact Name *</Label>
            <Input
              required
              value={contactForm.name}
              onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Role / Title</Label>
              <Input
                value={contactForm.role}
                onChange={(e) => setContactForm({ ...contactForm, role: e.target.value })}
              />
            </div>
            <div>
              <Label>Phone</Label>
              <Input
                value={contactForm.phone}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Email</Label>
            <Input
              type="email"
              value={contactForm.email}
              onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setContactModalClient(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={addContactMutation.isPending}>
              Add Contact
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Client Payment & Project Expense Modals */}
      <RecordClientPaymentModal
        client={paymentTarget}
        onClose={() => setPaymentTarget(null)}
      />
      <RecordClientExpenseModal
        client={expenseTarget}
        onClose={() => setExpenseTarget(null)}
      />
    </div>
  );
};
