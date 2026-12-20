import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, ShieldAlert } from 'lucide-react';
import { adminService } from '@/services/adminService';
import { Button, Card, ErrorState, LoadingState, PageHeader, Select } from '@/components/ui';
import { formatDateTime, formatLabel, getErrorMessage } from '@/utils/format';

export const AuditLogsPage: React.FC = () => {
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(0);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['audit-logs', entityType, page],
    queryFn: () => adminService.listAuditLogs({ entityType: entityType || undefined, page, size: 25 }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Audit Logs"
        subtitle="Immutable trail of authentication events, role updates, financial records, and administrative changes."
      />

      <Card className="p-4 flex items-center justify-between gap-4">
        <Select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(0);
          }}
          className="w-60"
        >
          <option value="">All Entity Types</option>
          <option value="USER">Users & Auth</option>
          <option value="EMPLOYEE">Employees</option>
          <option value="DEPARTMENT">Departments</option>
          <option value="PROJECT">Projects</option>
          <option value="TASK">Tasks</option>
          <option value="CLIENT">Clients</option>
          <option value="INVOICE">Invoices</option>
          <option value="PAYMENT">Payments</option>
          <option value="EXPENSE">Expenses</option>
          <option value="LEAVE_REQUEST">Leave Requests</option>
          <option value="DOCUMENT">Documents</option>
        </Select>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading audit trail..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {(data?.content || []).map((log) => (
                  <tr key={log.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                    <td className="px-4 py-3 text-[#6B7280] whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                    <td className="px-4 py-3 font-medium text-[#252525] dark:text-white">{log.actorEmail || 'System'}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded bg-[#FEE2E2] px-2 py-0.5 font-semibold text-[#DC2626]">
                        <ShieldAlert className="h-3 w-3" /> {formatLabel(log.action)}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#6B7280]">{log.entityType}</td>
                    <td className="px-4 py-3 text-[#252525] dark:text-gray-200">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data && (
            <div className="flex items-center justify-between border-t border-[#E5E7EB] px-4 py-3 text-xs text-[#6B7280] dark:border-[#2E3038]">
              <span>
                Page {data.page + 1} of {Math.max(1, data.totalPages)} · {data.totalElements} entries
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={data.page === 0} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button variant="secondary" size="sm" disabled={data.last} onClick={() => setPage((p) => p + 1)}>
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};

