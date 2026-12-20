import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Building, Phone, Mail, Globe, UserPlus } from 'lucide-react';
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
import { getErrorMessage } from '@/utils/format';
import type { Client } from '@/types';

export const ClientsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isClient = hasRole('CLIENT');
  const canManage = hasRole('SUPER_ADMIN', 'MANAGER');

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [contactModalClient, setContactModalClient] = useState<Client | null>(null);
  const [contactForm, setContactForm] = useState({ name: '', role: '', email: '', phone: '', primary: false });

  const [form, setForm] = useState({
    companyName: '',
    industry: '',
    email: '',
    phone: '',
    website: '',
    address: '',
    accountManagerId: '',
    requirements: '',
    status: 'ACTIVE',
    createPortalUser: true,
    contactName: '',
    initialPassword: '',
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
      const payload = {
        companyName: form.companyName,
        industry: form.industry || undefined,
        email: form.email,
        phone: form.phone || undefined,
        website: form.website || undefined,
        address: form.address || undefined,
        accountManagerId: form.accountManagerId || undefined,
        requirements: form.requirements || undefined,
        status: form.status,
        createPortalUser: form.createPortalUser,
        contactName: form.contactName || undefined,
        initialPassword: form.initialPassword || undefined,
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
      companyName: '',
      industry: '',
      email: '',
      phone: '',
      website: '',
      address: '',
      accountManagerId: '',
      requirements: '',
      status: 'ACTIVE',
      createPortalUser: true,
      contactName: '',
      initialPassword: '',
    });
    setModalOpen(true);
  };

  const openEdit = (c: Client) => {
    setEditing(c);
    setForm({
      companyName: c.companyName,
      industry: c.industry || '',
      email: c.email,
      phone: c.phone || '',
      website: c.website || '',
      address: c.address || '',
      accountManagerId: c.accountManagerId || '',
      requirements: c.requirements || '',
      status: c.status,
      createPortalUser: false,
      contactName: '',
      initialPassword: '',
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
            : 'Manage client accounts, contacts, portal access, and project requirements.'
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
              placeholder="Search clients by company, industry, or email..."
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
          action={canManage ? <Button onClick={openCreate}><Plus className="h-4 w-4" /> Register Client</Button> : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {clients.map((c) => (
            <Card key={c.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#DC2626]">
                    <Building className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#252525] dark:text-white">{c.companyName}</h3>
                    <p className="text-xs text-[#6B7280]">{c.industry || 'Enterprise Client'}</p>
                  </div>
                </div>
                <StatusBadge value={c.status} />
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <p className="flex items-center gap-1.5 text-[#252525] dark:text-gray-200"><Mail className="h-3.5 w-3.5 text-[#6B7280]" /> {c.email}</p>
                <p className="flex items-center gap-1.5 text-[#252525] dark:text-gray-200"><Phone className="h-3.5 w-3.5 text-[#6B7280]" /> {c.phone || '—'}</p>
                <p className="flex items-center gap-1.5 text-[#252525] dark:text-gray-200"><Globe className="h-3.5 w-3.5 text-[#6B7280]" /> {c.website || '—'}</p>
                <p className="text-[#6B7280]">
                  Account Mgr: <span className="font-semibold text-[#252525] dark:text-white">{c.accountManagerName || 'Unassigned'}</span>
                </p>
              </div>

              <div className="rounded-lg bg-[#F9FAFB] p-3 text-xs dark:bg-[#16171B]">
                <p className="font-semibold text-[#6B7280] uppercase tracking-wider text-[10px]">Project Requirements</p>
                <p className="mt-1 text-[#252525] dark:text-gray-200 whitespace-pre-line">
                  {c.requirements || 'No project requirements specified yet.'}
                </p>
              </div>

              {c.contacts.length > 0 && (
                <div className="border-t border-[#E5E7EB] pt-3 dark:border-[#2E3038]">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">Contacts</p>
                  <div className="space-y-1">
                    {c.contacts.map((ct) => (
                      <div key={ct.id} className="flex justify-between text-xs">
                        <span className="font-medium text-[#252525] dark:text-gray-200">{ct.name} {ct.role ? `(${ct.role})` : ''}</span>
                        <span className="text-[#6B7280]">{ct.email || ct.phone}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#2E3038]">
                <Button variant="secondary" size="sm" onClick={() => setContactModalClient(c)}>
                  <UserPlus className="h-3.5 w-3.5" /> Add Contact
                </Button>
                <Button size="sm" onClick={() => openEdit(c)}>
                  {isClient ? 'Update Requirements' : 'Edit Client'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Client Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? (isClient ? 'Update Requirements & Contact Info' : `Edit ${editing.companyName}`) : 'Register New Client'}
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          {!isClient && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label>Company Name *</Label>
                <Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              </div>
              <div>
                <Label>Industry</Label>
                <Input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
              </div>
              <div>
                <Label>Email *</Label>
                <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <Label>Website</Label>
                <Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
              </div>
              <div>
                <Label>Account Manager</Label>
                <Select value={form.accountManagerId} onChange={(e) => setForm({ ...form, accountManagerId: e.target.value })}>
                  <option value="">Unassigned</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.fullName}</option>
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
          )}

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

          <div>
            <Label>Project Requirements</Label>
            <Textarea
              rows={4}
              placeholder="Outline goals, deliverables, or change requests..."
              value={form.requirements}
              onChange={(e) => setForm({ ...form, requirements: e.target.value })}
            />
          </div>

          {!editing && !isClient && (
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-3 dark:border-[#2E3038] dark:bg-[#16171B]">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={form.createPortalUser}
                  onChange={(e) => setForm({ ...form, createPortalUser: e.target.checked })}
                  className="accent-[#DC2626]"
                />
                Create Client Portal login account
              </label>
              {form.createPortalUser && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Primary Contact Name</Label>
                    <Input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
                  </div>
                  <div>
                    <Label>Initial Password (default Kygon@2026)</Label>
                    <Input type="password" value={form.initialPassword} onChange={(e) => setForm({ ...form, initialPassword: e.target.value })} />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saveMutation.isPending}>Save</Button>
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
            <Button type="button" variant="secondary" onClick={() => setContactModalClient(null)}>Cancel</Button>
            <Button type="submit" loading={addContactMutation.isPending}>Add Contact</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

