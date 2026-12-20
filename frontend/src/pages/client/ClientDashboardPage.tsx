import React from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, TrendingUp, Milestone as MilestoneIcon, Receipt, CreditCard, FileText } from 'lucide-react';
import { Button, Card, CardHeader, PageHeader, StatCard } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatCurrency, formatDate } from '@/utils/format';

export const ClientDashboardPage: React.FC<{ data: Record<string, any> }> = ({ data }) => {
  const m = data.metrics || {};
  const projects: any[] = data.projects || [];
  const milestones: any[] = data.milestones || [];
  const invoices: any[] = data.recentInvoices || [];
  const payments: any[] = data.recentPayments || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Client Portal — ${data.clientName || 'Welcome'}`}
        subtitle="Real-time visibility into your active engagements, milestones, invoices, and shared deliverables."
        actions={
          <div className="flex gap-2">
            <Link to="/documents">
              <Button variant="secondary" size="sm">Shared Documents</Button>
            </Link>
            <Link to="/clients">
              <Button size="sm">Requirements & Contacts</Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active Projects" value={m.activeProjects ?? 0} subtext={`${m.totalProjects ?? 0} total engagements`} icon={<FolderKanban className="h-5 w-5" />} accent="red" />
        <StatCard label="Average Progress" value={`${m.avgProgress ?? 0}%`} subtext={`${m.upcomingMilestones ?? 0} upcoming milestones`} icon={<TrendingUp className="h-5 w-5" />} accent="green" />
        <StatCard label="Outstanding Balance" value={formatCurrency(m.outstandingAmount ?? 0)} subtext={`${m.invoiceCount ?? 0} total invoices`} icon={<Receipt className="h-5 w-5" />} accent="orange" />
        <StatCard label="Total Paid" value={formatCurrency(m.totalPaid ?? 0)} subtext={`${m.sharedDocuments ?? 0} shared documents`} icon={<CreditCard className="h-5 w-5" />} accent="green" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Your Projects"
            action={<Link to="/projects" className="text-xs font-semibold text-[#DC2626] hover:underline">Open Projects</Link>}
          />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {projects.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">No projects assigned yet.</p>
            ) : (
              projects.map((p) => (
                <Link key={p.id} to={`/projects/${p.id}`} className="block px-5 py-3.5 hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-[#DC2626]">{p.code}</span>
                      <p className="text-sm font-semibold text-[#252525] dark:text-white">{p.name}</p>
                    </div>
                    <StatusBadge value={p.status} />
                  </div>
                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="h-2 flex-1 rounded-full bg-[#F3F4F6] dark:bg-gray-800 overflow-hidden">
                      <div className="h-full rounded-full bg-[#DC2626]" style={{ width: `${p.progressPercent}%` }} />
                    </div>
                    <span className="text-xs font-semibold text-[#252525] dark:text-gray-200">{p.progressPercent}%</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Milestones" />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {milestones.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">No milestones recorded.</p>
            ) : (
              milestones.map((ms) => (
                <div key={ms.id} className="flex items-center justify-between px-5 py-3">
                  <div className="flex items-start gap-2.5">
                    <MilestoneIcon className="h-4 w-4 text-[#DC2626] mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-[#252525] dark:text-white">{ms.title}</p>
                      <p className="text-xs text-[#6B7280]">Due {formatDate(ms.dueDate)}</p>
                    </div>
                  </div>
                  <StatusBadge value={ms.status} />
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Recent Invoices"
            action={<Link to="/finance" className="text-xs font-semibold text-[#DC2626] hover:underline">All Invoices</Link>}
          />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {invoices.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">No invoices yet.</p>
            ) : (
              invoices.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-semibold text-[#252525] dark:text-white">{inv.invoiceNumber}</p>
                    <p className="text-xs text-[#6B7280]">Due {formatDate(inv.dueDate)} · Total {formatCurrency(inv.totalAmount)}</p>
                  </div>
                  <div className="text-right">
                    <StatusBadge value={inv.paymentStatus} />
                    <p className="mt-1 text-xs font-semibold text-[#252525] dark:text-gray-200">
                      Bal: {formatCurrency(inv.outstandingAmount)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Payment History"
            action={<Link to="/documents" className="text-xs font-semibold text-[#DC2626] hover:underline inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> Documents</Link>}
          />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {payments.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#6B7280]">No payments recorded yet.</p>
            ) : (
              payments.map((pay) => (
                <div key={pay.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-semibold text-[#252525] dark:text-white">{pay.receiptNumber}</p>
                    <p className="text-xs text-[#6B7280]">{formatDate(pay.paymentDate)} · {pay.paymentMethod}</p>
                  </div>
                  <span className="text-sm font-bold text-emerald-600">{formatCurrency(pay.amount)}</span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

