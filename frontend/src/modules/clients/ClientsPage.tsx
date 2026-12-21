import React, { useState } from 'react';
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
  Textarea,
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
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
  const canManage = hasRole('SUPER_ADMIN', 'MANAGER');

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [viewing, setViewing] = useState<Client | null>(null);
  const [contactModalClient, setContactModalClient] = useState<Client | null>(null);
  const [contactForm, setContactForm] = useState({ name: '', role: '', email: '', phone: '', primary: false });

  const [form, setForm] = useState({
    clientName: '',
    companyName: '',
    clientWork: '',
    serviceType: 'Website',
    agreedAmount: '',
    industry: '',
    email: '',
    phone: '',
    website: '',
    address: '',
    accountManagerId: '',
    requirements: '',
    status: 'ACTIVE',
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
      const parsedAmount = form.agreedAmount.trim() !== '' ? Number(form.agreedAmount) : undefined;
      const payload = {
        clientName: form.clientName || undefined,
        companyName: form.companyName,
        clientWork: form.clientWork || undefined,
        serviceType: form.serviceType || undefined,
        agreedAmount: parsedAmount !== undefined && !Number.isNaN(parsedAmount) ? parsedAmount : undefined,
        industry: form.industry || undefined,
        email: form.email,
        phone: form.phone || undefined,
        website: form.website || undefined,
        address: form.address || undefined,
        accountManagerId: form.accountManagerId || undefined,
        requirements: form.requirements || undefined,
        status: form.status,
        createPortalUser: false,
      };
      return editing ? clientService.update(editing.id, payload) : clientService.create(payload);
    },
    onSuccess: () => {
      showToast(editing ? 'Client updated' : 'Client registered', 'success');
      setModalOpen(false);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['clients'] });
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

  const openCreate = () => {
    setEditing(null);
    setForm({
      clientName: '',
      companyName: '',
      clientWork: '',
      serviceType: 'Website',
      agreedAmount: '',
      industry: '',
      email: '',
      phone: '',
      website: '',
      address: '',
      accountManagerId: '',
      requirements: '',
      status: 'ACTIVE',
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
      agreedAmount: c.agreedAmount !== undefined && c.agreedAmount !== null ? String(c.agreedAmount) : '',
      industry: c.industry || '',
      email: c.email,
      phone: c.phone || '',
      website: c.website || '',
      address: c.address || '',
      accountManagerId: c.accountManagerId || '',
      requirements: c.requirements || '',
      status: c.status,
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isClient ? 'Company Profile & Requirements' : 'Clients'}
        subtitle={
          isClient
            ? 'View your account manager details, contacts, and submit project requirements.'
            : 'Manage client details, mobile numbers, work type, service package, and agreed amounts.'
        }
        actions={
          canManage && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Register Client
            </Button>
          )
        }
      />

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
          title="No clients found"
          description="Register a client or convert a qualified CRM lead."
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
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Mobile & Work</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Manager</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {clients.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setViewing(c)}
                        className="block text-left font-semibold text-[#252525] hover:text-[#DC2626] dark:text-white"
                      >
                        {c.companyName}
                      </button>
                      <span className="text-xs text-[#6B7280]">
                        {c.clientName || c.email}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-[#252525] dark:text-gray-200">{c.phone || '—'}</p>
                      <p className="text-[#6B7280]">{c.clientWork || c.industry || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {c.serviceType ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#FEE2E2]/70 px-2 py-0.5 font-semibold text-[#DC2626]">
                          {c.serviceType}
                        </span>
                      ) : (
                        <span className="text-[#6B7280]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#252525] dark:text-white whitespace-nowrap">
                      {c.agreedAmount !== undefined && c.agreedAmount !== null
                        ? formatCurrency(c.agreedAmount)
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">
                      {c.accountManagerName || 'Unassigned'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={c.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <Button variant="ghost" size="sm" title="View details" onClick={() => setViewing(c)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => openEdit(c)}>
                          {isClient ? 'Update' : 'Edit'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Client Details Modal */}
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
              {viewing.agreedAmount !== undefined && viewing.agreedAmount !== null && (
                <span className="text-sm font-bold text-[#252525] dark:text-white">
                  Agreed: {formatCurrency(viewing.agreedAmount)}
                </span>
              )}
            </div>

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
              <p className="text-[#6B7280] sm:col-span-2">
                Account Mgr:{' '}
                <span className="font-semibold text-[#252525] dark:text-white">
                  {viewing.accountManagerName || 'Unassigned'}
                </span>
              </p>
            </div>

            <div className="rounded-lg bg-[#F9FAFB] p-3 text-xs dark:bg-[#16171B]">
              <p className="font-semibold text-[#6B7280] uppercase tracking-wider text-[10px]">
                Project Requirements / Notes
              </p>
              <p className="mt-1 text-[#252525] dark:text-gray-200 whitespace-pre-line">
                {viewing.requirements || 'No project requirements specified yet.'}
              </p>
            </div>

            {viewing.contacts.length > 0 && (
              <div className="border-t border-[#E5E7EB] pt-3 dark:border-[#2E3038]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">
                  Contacts
                </p>
                <div className="space-y-1">
                  {viewing.contacts.map((ct) => (
                    <div key={ct.id} className="flex justify-between text-xs">
                      <span className="font-medium text-[#252525] dark:text-gray-200">
                        {ct.name} {ct.role ? `(${ct.role})` : ''}
                      </span>
                      <span className="text-[#6B7280]">{ct.email || ct.phone}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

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
            </div>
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
                  <Label>Agreed Amount (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    autoComplete="off"
                    placeholder="e.g. 25000"
                    value={form.agreedAmount}
                    onChange={(e) => setForm({ ...form, agreedAmount: e.target.value })}
                  />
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
    </div>
  );
};
