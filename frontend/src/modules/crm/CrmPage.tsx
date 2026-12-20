import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ArrowRightCircle, PhoneCall, FileCheck2 } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { crmService } from '@/services/crmService';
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
import { formatCurrency, formatDate, formatDateTime, formatLabel, getErrorMessage } from '@/utils/format';
import type { Lead, LeadStage } from '@/types';

const PIPELINE_STAGES: LeadStage[] = [
  'NEW',
  'CONTACTED',
  'DISCUSSION',
  'PROPOSAL_SENT',
  'NEGOTIATION',
  'WON',
  'LOST',
];

export const CrmPage: React.FC = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'pipeline' | 'proposals'>('pipeline');
  const [leadModal, setLeadModal] = useState(false);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [proposalModal, setProposalModal] = useState(false);

  const [leadForm, setLeadForm] = useState({
    title: '',
    companyName: '',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    stage: 'NEW' as LeadStage,
    estimatedValue: '',
    source: 'WEBSITE',
    assignedToId: '',
    nextFollowUp: '',
    notes: '',
  });

  const [activityForm, setActivityForm] = useState({ activityType: 'CALL', summary: '' });
  const [proposalForm, setProposalForm] = useState({
    title: '',
    leadId: '',
    clientId: '',
    amount: '',
    status: 'SENT',
    validUntil: '',
    summary: '',
  });

  const { data: leads = [], isLoading, error, refetch } = useQuery({
    queryKey: ['crm-leads'],
    queryFn: () => crmService.listLeads(),
  });

  const { data: proposals = [] } = useQuery({
    queryKey: ['crm-proposals'],
    queryFn: crmService.listProposals,
  });

  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientService.list(),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees-compact'],
    queryFn: employeeService.listCompact,
  });

  const { data: activities = [] } = useQuery({
    queryKey: ['lead-activities', selectedLead?.id],
    queryFn: () => crmService.listActivities(selectedLead!.id),
    enabled: Boolean(selectedLead),
  });

  const createLeadMutation = useMutation({
    mutationFn: () =>
      crmService.createLead({
        ...leadForm,
        estimatedValue: leadForm.estimatedValue ? Number(leadForm.estimatedValue) : undefined,
        assignedToId: leadForm.assignedToId || undefined,
        nextFollowUp: leadForm.nextFollowUp || undefined,
      }),
    onSuccess: () => {
      showToast('Lead added to pipeline', 'success');
      setLeadModal(false);
      queryClient.invalidateQueries({ queryKey: ['crm-leads'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const stageMutation = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: string }) => crmService.updateStage(id, stage),
    onSuccess: () => {
      showToast('Lead stage updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['crm-leads'] });
      if (selectedLead) queryClient.invalidateQueries({ queryKey: ['lead-activities', selectedLead.id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const convertMutation = useMutation({
    mutationFn: crmService.convertLead,
    onSuccess: () => {
      showToast('Lead converted to active client!', 'success');
      setSelectedLead(null);
      queryClient.invalidateQueries({ queryKey: ['crm-leads'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const addActivityMutation = useMutation({
    mutationFn: () => crmService.addActivity(selectedLead!.id, activityForm),
    onSuccess: () => {
      showToast('Follow-up logged', 'success');
      setActivityForm({ activityType: 'CALL', summary: '' });
      queryClient.invalidateQueries({ queryKey: ['lead-activities', selectedLead?.id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const createProposalMutation = useMutation({
    mutationFn: () =>
      crmService.createProposal({
        ...proposalForm,
        leadId: proposalForm.leadId || undefined,
        clientId: proposalForm.clientId || undefined,
        amount: Number(proposalForm.amount),
        validUntil: proposalForm.validUntil || undefined,
      }),
    onSuccess: () => {
      showToast('Proposal created', 'success');
      setProposalModal(false);
      queryClient.invalidateQueries({ queryKey: ['crm-proposals'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="CRM & Sales Pipeline"
        subtitle="Track prospective leads, follow-up activities, proposals, and client conversions."
        actions={
          <div className="flex gap-2">
            <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-0.5 dark:border-[#2E3038] dark:bg-[#1D1E22]">
              <button
                onClick={() => setTab('pipeline')}
                className={`rounded-md px-3 py-1 text-xs font-medium ${tab === 'pipeline' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'}`}
              >
                Lead Pipeline
              </button>
              <button
                onClick={() => setTab('proposals')}
                className={`rounded-md px-3 py-1 text-xs font-medium ${tab === 'proposals' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'}`}
              >
                Proposals ({proposals.length})
              </button>
            </div>
            {tab === 'pipeline' ? (
              <Button onClick={() => setLeadModal(true)}>
                <Plus className="h-4 w-4" /> New Lead
              </Button>
            ) : (
              <Button onClick={() => setProposalModal(true)}>
                <Plus className="h-4 w-4" /> New Proposal
              </Button>
            )}
          </div>
        }
      />

      {isLoading ? (
        <LoadingState label="Loading CRM pipeline..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : tab === 'pipeline' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-7">
          {PIPELINE_STAGES.map((stage) => {
            const stageLeads = leads.filter((l) => l.stage === stage);
            return (
              <div key={stage} className="rounded-xl border border-[#E5E7EB] bg-[#F3F4F6]/70 p-3 dark:border-[#2E3038] dark:bg-[#16171B]">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#252525] dark:text-gray-200">
                    {formatLabel(stage)}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#DC2626] border border-[#E5E7EB]">
                    {stageLeads.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {stageLeads.map((lead) => (
                    <div
                      key={lead.id}
                      onClick={() => setSelectedLead(lead)}
                      className="cursor-pointer rounded-lg border border-[#E5E7EB] bg-white p-3 hover:border-[#DC2626] transition-colors dark:border-[#2E3038] dark:bg-[#1D1E22]"
                    >
                      <p className="text-xs font-bold text-[#252525] dark:text-white">{lead.title}</p>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">{lead.companyName}</p>
                      {lead.estimatedValue != null && (
                        <p className="mt-1.5 text-xs font-semibold text-[#DC2626]">
                          {formatCurrency(lead.estimatedValue)}
                        </p>
                      )}
                      {lead.nextFollowUp && (
                        <p className="mt-1 text-[10px] text-[#6B7280]">Follow-up: {formatDate(lead.nextFollowUp)}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : proposals.length === 0 ? (
        <EmptyState title="No proposals created" description="Create a commercial proposal for a lead or active client." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Proposal</th>
                  <th className="px-4 py-3">Client / Lead</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Valid Until</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {proposals.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-semibold text-[#252525] dark:text-white">{p.title}</td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{p.clientName || p.leadTitle || '—'}</td>
                    <td className="px-4 py-3 font-semibold text-[#252525] dark:text-white">{formatCurrency(p.amount)}</td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{formatDate(p.validUntil)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* New Lead Modal */}
      <Modal open={leadModal} onClose={() => setLeadModal(false)} title="Add Sales Lead" maxWidth="max-w-xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createLeadMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Opportunity Title *</Label>
              <Input required value={leadForm.title} onChange={(e) => setLeadForm({ ...leadForm, title: e.target.value })} />
            </div>
            <div>
              <Label>Company Name *</Label>
              <Input required value={leadForm.companyName} onChange={(e) => setLeadForm({ ...leadForm, companyName: e.target.value })} />
            </div>
            <div>
              <Label>Contact Person *</Label>
              <Input required value={leadForm.contactName} onChange={(e) => setLeadForm({ ...leadForm, contactName: e.target.value })} />
            </div>
            <div>
              <Label>Contact Email</Label>
              <Input type="email" value={leadForm.contactEmail} onChange={(e) => setLeadForm({ ...leadForm, contactEmail: e.target.value })} />
            </div>
            <div>
              <Label>Contact Phone</Label>
              <Input value={leadForm.contactPhone} onChange={(e) => setLeadForm({ ...leadForm, contactPhone: e.target.value })} />
            </div>
            <div>
              <Label>Estimated Value</Label>
              <Input type="number" step="0.01" value={leadForm.estimatedValue} onChange={(e) => setLeadForm({ ...leadForm, estimatedValue: e.target.value })} />
            </div>
            <div>
              <Label>Owner</Label>
              <Select value={leadForm.assignedToId} onChange={(e) => setLeadForm({ ...leadForm, assignedToId: e.target.value })}>
                <option value="">Unassigned</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.fullName}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Next Follow-Up</Label>
              <Input type="date" value={leadForm.nextFollowUp} onChange={(e) => setLeadForm({ ...leadForm, nextFollowUp: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea value={leadForm.notes} onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setLeadModal(false)}>Cancel</Button>
            <Button type="submit" loading={createLeadMutation.isPending}>Create Lead</Button>
          </div>
        </form>
      </Modal>

      {/* Lead Detail & Activities Modal */}
      <Modal
        open={Boolean(selectedLead)}
        onClose={() => setSelectedLead(null)}
        title={selectedLead?.title || ''}
        subtitle={selectedLead ? `${selectedLead.companyName} · ${selectedLead.contactName}` : ''}
        maxWidth="max-w-2xl"
      >
        {selectedLead && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Select
                  value={selectedLead.stage}
                  onChange={(e) => {
                    stageMutation.mutate({ id: selectedLead.id, stage: e.target.value });
                    setSelectedLead({ ...selectedLead, stage: e.target.value as LeadStage });
                  }}
                  className="w-48"
                >
                  {PIPELINE_STAGES.map((s) => (
                    <option key={s} value={s}>{formatLabel(s)}</option>
                  ))}
                </Select>
                {selectedLead.estimatedValue != null && (
                  <span className="text-sm font-bold text-[#DC2626]">{formatCurrency(selectedLead.estimatedValue)}</span>
                )}
              </div>

              {!selectedLead.convertedClientId && (
                <Button size="sm" loading={convertMutation.isPending} onClick={() => convertMutation.mutate(selectedLead.id)}>
                  <ArrowRightCircle className="h-4 w-4" /> Convert to Client
                </Button>
              )}
              {selectedLead.convertedClientId && <StatusBadge value="WON" />}
            </div>

            <div className="border-t border-[#E5E7EB] pt-4 dark:border-[#2E3038]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280] mb-2">Log Follow-up Activity</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addActivityMutation.mutate();
                }}
                className="flex gap-2 mb-3"
              >
                <Select
                  value={activityForm.activityType}
                  onChange={(e) => setActivityForm({ ...activityForm, activityType: e.target.value })}
                  className="w-32"
                >
                  <option value="CALL">Call</option>
                  <option value="EMAIL">Email</option>
                  <option value="MEETING">Meeting</option>
                  <option value="NOTE">Note</option>
                </Select>
                <Input
                  required
                  placeholder="Summary of call, email, or meeting..."
                  value={activityForm.summary}
                  onChange={(e) => setActivityForm({ ...activityForm, summary: e.target.value })}
                />
                <Button type="submit" size="sm" loading={addActivityMutation.isPending}>
                  <PhoneCall className="h-4 w-4" /> Log
                </Button>
              </form>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {activities.map((a) => (
                  <div key={a.id} className="rounded-lg bg-[#F9FAFB] p-2.5 text-xs dark:bg-[#16171B]">
                    <div className="flex justify-between font-semibold">
                      <span className="text-[#DC2626]">{formatLabel(a.activityType)} · {a.loggedByName}</span>
                      <span className="text-[#6B7280]">{formatDateTime(a.activityDate)}</span>
                    </div>
                    <p className="mt-1 text-[#252525] dark:text-gray-200">{a.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Create Proposal Modal */}
      <Modal open={proposalModal} onClose={() => setProposalModal(false)} title="Create Proposal">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createProposalMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Title *</Label>
            <Input required value={proposalForm.title} onChange={(e) => setProposalForm({ ...proposalForm, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Linked Lead</Label>
              <Select value={proposalForm.leadId} onChange={(e) => setProposalForm({ ...proposalForm, leadId: e.target.value })}>
                <option value="">None</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>{l.title}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Linked Client</Label>
              <Select value={proposalForm.clientId} onChange={(e) => setProposalForm({ ...proposalForm, clientId: e.target.value })}>
                <option value="">None</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Amount *</Label>
              <Input type="number" step="0.01" required value={proposalForm.amount} onChange={(e) => setProposalForm({ ...proposalForm, amount: e.target.value })} />
            </div>
            <div>
              <Label>Valid Until</Label>
              <Input type="date" value={proposalForm.validUntil} onChange={(e) => setProposalForm({ ...proposalForm, validUntil: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Summary</Label>
            <Textarea value={proposalForm.summary} onChange={(e) => setProposalForm({ ...proposalForm, summary: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setProposalModal(false)}>Cancel</Button>
            <Button type="submit" loading={createProposalMutation.isPending}>
              <FileCheck2 className="h-4 w-4" /> Save Proposal
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

