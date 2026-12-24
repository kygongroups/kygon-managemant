import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  PhoneCall,
  Edit2,
  Trash2,
  MessageSquarePlus,
  Users,
  PhoneForwarded,
  CalendarClock,
  CheckCircle2,
  RotateCcw,
  MessageCircle,
} from 'lucide-react';
import { BulkWhatsAppModal } from '@/modules/clients/BulkWhatsAppModal';
import { useToast } from '@/contexts/ToastContext';
import { clientInterestService } from '@/services/clientInterestService';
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
import { formatDate, formatDateTime, getErrorMessage } from '@/utils/format';
import type { ClientInterest, ClientInterestStatus } from '@/types';

const SERVICE_CATEGORIES = [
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

const STATUS_OPTIONS: Array<{ value: ClientInterestStatus; label: string }> = [
  { value: 'NEW', label: 'New' },
  { value: 'CONTACTED', label: 'Contacted' },
  { value: 'INTERESTED', label: 'Interested' },
  { value: 'FOLLOW_UP_REQUIRED', label: 'Follow-up Required' },
  { value: 'CONVERTED', label: 'Converted' },
  { value: 'NOT_INTERESTED', label: 'Not Interested' },
  { value: 'ALREADY_WEBSITE_ACTIVE', label: 'Already Website + Active' },
  { value: 'ALREADY_WEBSITE_INACTIVE', label: 'Already Website + Inactive' },
  { value: 'CALL_NOT_ATTENDED', label: 'Call Not Attended' },
];

export const ClientInterestPage: React.FC = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateAddedFilter, setDateAddedFilter] = useState('');
  const [followUpFilter, setFollowUpFilter] = useState('');
  const [managerFilter, setManagerFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ClientInterest | null>(null);

  const [notesTarget, setNotesTarget] = useState<ClientInterest | null>(null);
  const [noteText, setNoteText] = useState('');
  const [noteFollowUpDate, setNoteFollowUpDate] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkWhatsAppOpen, setBulkWhatsAppOpen] = useState(false);

  const [form, setForm] = useState({
    clientName: '',
    workRequired: '',
    address: '',
    contactNumber: '',
    serviceCategory: 'Website',
    dateAdded: new Date().toISOString().slice(0, 10),
    followUpDate: '',
    status: 'NEW' as ClientInterestStatus,
    assignedManagerId: '',
    remarks: '',
  });

  const activeFilters = {
    search: search.trim() || undefined,
    serviceCategory: serviceFilter || undefined,
    location: locationFilter.trim() || undefined,
    status: statusFilter || undefined,
    dateAdded: dateAddedFilter || undefined,
    followUpDate: followUpFilter || undefined,
    assignedManagerId: managerFilter || undefined,
  };

  const hasActiveFilters = Boolean(
    search ||
      serviceFilter ||
      locationFilter ||
      statusFilter ||
      dateAddedFilter ||
      followUpFilter ||
      managerFilter
  );

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['client-interests', activeFilters],
    queryFn: () => clientInterestService.list(activeFilters),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees-compact'],
    queryFn: employeeService.listCompact,
  });

  const { data: notes = [], isLoading: notesLoading } = useQuery({
    queryKey: ['client-interest-notes', notesTarget?.id],
    queryFn: () => clientInterestService.listNotes(notesTarget!.id),
    enabled: Boolean(notesTarget),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        clientName: form.clientName,
        workRequired: form.workRequired,
        address: form.address || undefined,
        contactNumber: form.contactNumber,
        serviceCategory: form.serviceCategory || undefined,
        dateAdded: form.dateAdded || undefined,
        followUpDate: form.followUpDate || undefined,
        status: form.status,
        assignedManagerId: form.assignedManagerId || undefined,
        remarks: form.remarks || undefined,
      };
      return editing
        ? clientInterestService.update(editing.id, payload)
        : clientInterestService.create(payload);
    },
    onSuccess: () => {
      showToast(editing ? 'Client enquiry updated' : 'Client enquiry added', 'success');
      setModalOpen(false);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['client-interests'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ClientInterestStatus }) =>
      clientInterestService.updateStatus(id, status),
    onSuccess: () => {
      showToast('Status updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['client-interests'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => clientInterestService.delete(id),
    onSuccess: () => {
      showToast('Client enquiry deleted', 'success');
      queryClient.invalidateQueries({ queryKey: ['client-interests'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const addNoteMutation = useMutation({
    mutationFn: () =>
      clientInterestService.addNote(notesTarget!.id, {
        note: noteText,
        followUpDate: noteFollowUpDate || undefined,
      }),
    onSuccess: () => {
      showToast('Follow-up note added', 'success');
      setNoteText('');
      setNoteFollowUpDate('');
      queryClient.invalidateQueries({ queryKey: ['client-interest-notes', notesTarget?.id] });
      queryClient.invalidateQueries({ queryKey: ['client-interests'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      clientName: '',
      workRequired: '',
      address: '',
      contactNumber: '',
      serviceCategory: 'Website',
      dateAdded: new Date().toISOString().slice(0, 10),
      followUpDate: '',
      status: 'NEW',
      assignedManagerId: '',
      remarks: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: ClientInterest) => {
    setEditing(item);
    setForm({
      clientName: item.clientName,
      workRequired: item.workRequired,
      address: item.address || '',
      contactNumber: item.contactNumber,
      serviceCategory: item.serviceCategory || 'Website',
      dateAdded: item.dateAdded || new Date().toISOString().slice(0, 10),
      followUpDate: item.followUpDate || '',
      status: item.status,
      assignedManagerId: item.assignedManagerId || '',
      remarks: item.remarks || '',
    });
    setModalOpen(true);
  };

  const handleDelete = (item: ClientInterest) => {
    if (window.confirm(`Delete enquiry for "${item.clientName}"?`)) {
      deleteMutation.mutate(item.id);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setServiceFilter('');
    setLocationFilter('');
    setStatusFilter('');
    setDateAddedFilter('');
    setFollowUpFilter('');
    setManagerFilter('');
  };

  const items = data?.items ?? [];
  const summary = data?.summary ?? {
    totalLeads: 0,
    contactedLeads: 0,
    pendingFollowUps: 0,
    convertedClients: 0,
  };

  const allVisibleSelected = items.length > 0 && items.every((item) => selectedIds.has(item.id));
  const selectedClients = items.filter((item) => selectedIds.has(item.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((item) => item.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Interest"
        subtitle="Manage client enquiries, follow-ups, call outreach, and conversion status."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add Client
          </Button>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Leads"
          value={summary.totalLeads}
          subtext="All recorded client enquiries"
          icon={<Users className="h-5 w-5" />}
          accent="neutral"
        />
        <StatCard
          label="Contacted Leads"
          value={summary.contactedLeads}
          subtext="Outreach initiated"
          icon={<PhoneForwarded className="h-5 w-5" />}
          accent="red"
        />
        <StatCard
          label="Pending Follow-ups"
          value={summary.pendingFollowUps}
          subtext="Follow-up required or scheduled"
          icon={<CalendarClock className="h-5 w-5" />}
          accent="orange"
        />
        <StatCard
          label="Converted Clients"
          value={summary.convertedClients}
          subtext="Successfully converted"
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="green"
        />
      </div>

      {/* Search & Filters */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
            <Input
              placeholder="Search by client name, work required, or mobile number..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {hasActiveFilters && (
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              <RotateCcw className="h-3.5 w-3.5" /> Clear Filters
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <Label className="mb-1 text-[11px] text-[#6B7280]">Service Type</Label>
            <Select value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)}>
              <option value="">All Services</option>
              {SERVICE_CATEGORIES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label className="mb-1 text-[11px] text-[#6B7280]">Location</Label>
            <Input
              placeholder="Filter by city / address"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
            />
          </div>
          <div>
            <Label className="mb-1 text-[11px] text-[#6B7280]">Status</Label>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label className="mb-1 text-[11px] text-[#6B7280]">Date Added</Label>
            <Input
              type="date"
              value={dateAddedFilter}
              onChange={(e) => setDateAddedFilter(e.target.value)}
            />
          </div>
          <div>
            <Label className="mb-1 text-[11px] text-[#6B7280]">Follow-up Date</Label>
            <Input
              type="date"
              value={followUpFilter}
              onChange={(e) => setFollowUpFilter(e.target.value)}
            />
          </div>
          <div>
            <Label className="mb-1 text-[11px] text-[#6B7280]">Assigned Manager</Label>
            <Select value={managerFilter} onChange={(e) => setManagerFilter(e.target.value)}>
              <option value="">All Managers</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.fullName}</option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* Client Interest Table */}
      {isLoading ? (
        <LoadingState label="Loading client enquiries..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No client enquiries found"
          description={
            hasActiveFilters
              ? 'Try clearing or adjusting your search filters.'
              : 'Add your first potential client enquiry to start tracking follow-ups.'
          }
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add Client
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 dark:border-[#2E3038] dark:bg-[#16171B]">
            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-[#252525] dark:text-gray-200">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  className="h-4 w-4 rounded border-[#D1D5DB] accent-[#DC2626]"
                />
                Select All ({items.length})
              </label>
              {selectedIds.size > 0 && (
                <span className="rounded-full bg-[#FEE2E2] px-2.5 py-0.5 font-semibold text-[#DC2626]">
                  {selectedIds.size} selected
                </span>
              )}
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-xs font-medium text-[#6B7280] hover:text-[#DC2626] hover:underline"
                >
                  Clear selection
                </button>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              disabled={selectedClients.length === 0}
              onClick={() => setBulkWhatsAppOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
            >
              <MessageCircle className="h-4 w-4" />
              Send Bulk WhatsApp{selectedClients.length > 0 ? ` (${selectedClients.length})` : ''}
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all clients"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-[#D1D5DB] accent-[#DC2626]"
                    />
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">Client & Mobile</th>
                  <th className="px-3 py-3 whitespace-nowrap">Work & Service</th>
                  <th className="px-3 py-3 whitespace-nowrap">Address</th>
                  <th className="px-3 py-3 whitespace-nowrap">Dates</th>
                  <th className="px-3 py-3 whitespace-nowrap">Manager & Remarks</th>
                  <th className="px-3 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {items.map((item) => (
                  <tr key={item.id} className="align-middle hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${item.clientName}`}
                        checked={selectedIds.has(item.id)}
                        onChange={() => toggleSelectOne(item.id)}
                        className="h-4 w-4 rounded border-[#D1D5DB] accent-[#DC2626]"
                      />
                    </td>
                    <td className="px-4 py-3 min-w-[165px]">
                      <p className="font-semibold text-[#252525] dark:text-white">{item.clientName}</p>
                      <p className="mt-0.5 text-xs text-[#6B7280] tabular-nums whitespace-nowrap">
                        {item.contactNumber}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-xs min-w-[165px]">
                      <p className="font-medium text-[#252525] dark:text-gray-200">{item.workRequired}</p>
                      {item.serviceCategory && (
                        <span className="mt-1 inline-flex items-center rounded-md bg-[#FEE2E2]/70 px-2 py-0.5 font-semibold text-[#DC2626] whitespace-nowrap">
                          {item.serviceCategory}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-[#6B7280] max-w-[180px]">
                      <p className="line-clamp-2">{item.address || '—'}</p>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <p className="text-[#252525] dark:text-gray-200">
                        Added: {formatDate(item.dateAdded)}
                      </p>
                      <p className="mt-0.5 text-[#6B7280]">
                        Follow-up: {item.followUpDate ? formatDate(item.followUpDate) : '—'}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-xs max-w-[200px]">
                      <p className="font-medium text-[#252525] dark:text-gray-200">
                        {item.assignedManagerName || 'Unassigned'}
                      </p>
                      <p className="mt-0.5 truncate text-[#6B7280]">{item.remarks || '—'}</p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <StatusBadge value={item.status} />
                        <Select
                          value={item.status}
                          onChange={(e) =>
                            statusMutation.mutate({
                              id: item.id,
                              status: e.target.value as ClientInterestStatus,
                            })
                          }
                          className="h-7 text-[11px] py-0 px-2 min-w-[138px]"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <a
                          href={`tel:${item.contactNumber.replace(/\s+/g, '')}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-700"
                          title={`Call ${item.contactNumber}`}
                        >
                          <PhoneCall className="h-3.5 w-3.5" /> Call
                        </a>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="px-2.5"
                          title="Follow-up notes"
                          onClick={() => {
                            setNotesTarget(item);
                            setNoteText('');
                            setNoteFollowUpDate(item.followUpDate || '');
                          }}
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" /> Notes
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Edit enquiry"
                          onClick={() => openEdit(item)}
                        >
                          <Edit2 className="h-4 w-4 text-[#6B7280]" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Delete enquiry"
                          onClick={() => handleDelete(item)}
                          disabled={deleteMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4 text-[#DC2626]" />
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

      {/* Add / Edit Client Interest Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Enquiry — ${editing.clientName}` : 'Add Client Enquiry'}
        maxWidth="max-w-xl"
      >
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Client Name *</Label>
              <Input
                required
                placeholder="e.g. Karthik Raja"
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
              />
            </div>
            <div>
              <Label>Contact Number *</Label>
              <Input
                required
                type="tel"
                placeholder="e.g. +91 98765 43210"
                value={form.contactNumber}
                onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Work Required *</Label>
              <Input
                required
                placeholder="e.g. Company Website, Billing Software, Mobile App..."
                value={form.workRequired}
                onChange={(e) => setForm({ ...form, workRequired: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Address</Label>
              <Textarea
                rows={2}
                placeholder="Street, area, city..."
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <div>
              <Label>Service Category</Label>
              <Select
                value={form.serviceCategory}
                onChange={(e) => setForm({ ...form, serviceCategory: e.target.value })}
              >
                {SERVICE_CATEGORIES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ClientInterestStatus })}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Date Added</Label>
              <Input
                type="date"
                value={form.dateAdded}
                onChange={(e) => setForm({ ...form, dateAdded: e.target.value })}
              />
            </div>
            <div>
              <Label>Follow-up Date</Label>
              <Input
                type="date"
                value={form.followUpDate}
                onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
              />
            </div>
            {editing && (
              <div className="sm:col-span-2">
                <Label>Assigned Manager</Label>
                <Select
                  value={form.assignedManagerId}
                  onChange={(e) => setForm({ ...form, assignedManagerId: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.fullName}</option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          <div>
            <Label>Remarks</Label>
            <Textarea
              rows={3}
              placeholder="Initial discussion notes, budget expectation, or next steps..."
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveMutation.isPending}>
              {editing ? 'Save Changes' : 'Add Client'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Follow-up Notes Modal */}
      <Modal
        open={Boolean(notesTarget)}
        onClose={() => setNotesTarget(null)}
        title={notesTarget ? `Follow-up Notes — ${notesTarget.clientName}` : 'Follow-up Notes'}
        subtitle={notesTarget ? `${notesTarget.workRequired} · ${notesTarget.contactNumber}` : undefined}
        maxWidth="max-w-lg"
      >
        {notesTarget && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addNoteMutation.mutate();
              }}
              className="space-y-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#2E3038] dark:bg-[#16171B]"
            >
              <div>
                <Label>New Follow-up Note *</Label>
                <Textarea
                  required
                  rows={2}
                  placeholder="Call summary, client feedback, or next action..."
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-[180px] flex-1">
                  <Label>Next Follow-up Date (optional)</Label>
                  <Input
                    type="date"
                    value={noteFollowUpDate}
                    onChange={(e) => setNoteFollowUpDate(e.target.value)}
                  />
                </div>
                <Button type="submit" size="sm" loading={addNoteMutation.isPending}>
                  Add Note
                </Button>
              </div>
            </form>

            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {notesLoading ? (
                <p className="py-4 text-center text-xs text-[#6B7280]">Loading notes...</p>
              ) : notes.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#6B7280]">
                  No follow-up notes recorded yet.
                </p>
              ) : (
                notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-[#E5E7EB] bg-white p-3 text-xs dark:border-[#2E3038] dark:bg-[#1D1E22]"
                  >
                    <p className="text-[#252525] dark:text-gray-200 whitespace-pre-line">{n.note}</p>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                      <span>{n.loggedByName || 'Admin'}</span>
                      <span>
                        {n.followUpDate ? `Next: ${formatDate(n.followUpDate)} · ` : ''}
                        {formatDateTime(n.createdAt)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>
      {/* Bulk WhatsApp Composer Modal */}
      <BulkWhatsAppModal
        open={bulkWhatsAppOpen}
        onClose={() => setBulkWhatsAppOpen(false)}
        selectedClients={selectedClients}
      />
    </div>
  );
};
