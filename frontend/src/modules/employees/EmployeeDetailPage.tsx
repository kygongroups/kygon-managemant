import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, Upload, FileText, Mail, Phone, MapPin, Shield } from 'lucide-react';
import { employeeService } from '@/services/employeeService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Button, Card, CardHeader, ErrorState, Input, Label, LoadingState, PageHeader } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatCurrency, formatDate, formatFileSize, getErrorMessage, triggerBlobDownload } from '@/utils/format';

export const EmployeeDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [docTitle, setDocTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const { data: emp, isLoading, error, refetch } = useQuery({
    queryKey: ['employee', id],
    queryFn: () => employeeService.getById(id!),
    enabled: Boolean(id),
  });

  const canViewDocs = Boolean(
    emp && (hasRole('SUPER_ADMIN') || hasRole('MANAGER') || user?.id === emp.userId)
  );

  const { data: docs = [] } = useQuery({
    queryKey: ['employee-docs', id],
    queryFn: () => employeeService.listDocuments(id!),
    enabled: Boolean(id && canViewDocs),
  });

  const uploadDocMutation = useMutation({
    mutationFn: () => employeeService.uploadDocument(id!, docTitle || selectedFile!.name, selectedFile!),
    onSuccess: () => {
      showToast('Employee document uploaded', 'success');
      setDocTitle('');
      setSelectedFile(null);
      queryClient.invalidateQueries({ queryKey: ['employee-docs', id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState label="Loading employee profile..." />;
  if (error || !emp) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;

  const canUpload = hasRole('SUPER_ADMIN') || user?.id === emp.userId;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/employees">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" /> Back to Directory
          </Button>
        </Link>
      </div>

      <PageHeader
        title={emp.fullName}
        subtitle={`${emp.employeeCode} · ${emp.designationTitle || 'Team Member'} · ${emp.departmentName || 'Unassigned Department'}`}
        actions={<StatusBadge value={emp.employmentStatus} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FEE2E2] text-lg font-bold text-[#DC2626]">
              {emp.firstName.charAt(0)}{emp.lastName.charAt(0)}
            </div>
            <div>
              <p className="text-base font-semibold text-[#252525] dark:text-white">{emp.fullName}</p>
              <p className="text-xs text-[#DC2626] font-semibold">{emp.employeeCode}</p>
              <p className="text-xs text-[#6B7280]">{emp.employmentType.replace('_', ' ')}</p>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[#E5E7EB] pt-4 text-xs dark:border-[#2E3038]">
            <p className="flex items-center gap-2 text-[#252525] dark:text-gray-200">
              <Mail className="h-4 w-4 text-[#6B7280]" /> {emp.email}
            </p>
            <p className="flex items-center gap-2 text-[#252525] dark:text-gray-200">
              <Phone className="h-4 w-4 text-[#6B7280]" /> {emp.phone || 'Not provided'}
            </p>
            <p className="flex items-center gap-2 text-[#252525] dark:text-gray-200">
              <MapPin className="h-4 w-4 text-[#6B7280]" /> {emp.address || 'Not provided'}
            </p>
            <p className="flex items-center gap-2 text-[#252525] dark:text-gray-200">
              <Shield className="h-4 w-4 text-[#6B7280]" /> Emergency: {emp.emergencyContactName || '—'} ({emp.emergencyContactPhone || '—'})
            </p>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Employment Details & Work History" />
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 text-sm">
            <div>
              <p className="text-xs text-[#6B7280]">Department</p>
              <p className="font-medium text-[#252525] dark:text-white">{emp.departmentName || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Designation</p>
              <p className="font-medium text-[#252525] dark:text-white">{emp.designationTitle || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Reporting Manager</p>
              <p className="font-medium text-[#252525] dark:text-white">{emp.reportingManagerName || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Joining Date</p>
              <p className="font-medium text-[#252525] dark:text-white">{formatDate(emp.joiningDate)}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Leave Balance</p>
              <p className="font-medium text-[#252525] dark:text-white">{emp.leaveBalance} days remaining</p>
            </div>
            {emp.salary != null && (
              <div>
                <p className="text-xs text-[#6B7280]">Compensation</p>
                <p className="font-semibold text-[#252525] dark:text-white">{formatCurrency(emp.salary)}</p>
              </div>
            )}
            <div className="sm:col-span-2 border-t border-[#E5E7EB] pt-4 dark:border-[#2E3038]">
              <p className="text-xs text-[#6B7280] mb-1">Work History & Background</p>
              <p className="text-sm text-[#252525] dark:text-gray-200 whitespace-pre-line">
                {emp.workHistory || 'No work history notes recorded yet.'}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {canViewDocs && (
        <Card>
          <CardHeader title="Employee Documents" subtitle="Confidential HR records stored in private object storage" />
          <div className="p-5 space-y-4">
            {canUpload && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (selectedFile) uploadDocMutation.mutate();
                }}
                className="flex flex-wrap items-end gap-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 dark:border-[#2E3038] dark:bg-[#16171B]"
              >
                <div className="flex-1 min-w-[200px]">
                  <Label>Document Title</Label>
                  <Input
                    placeholder="e.g. Signed Employment Contract"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                  />
                </div>
                <div className="flex-1 min-w-[220px]">
                  <Label>Select File</Label>
                  <Input
                    type="file"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                </div>
                <Button type="submit" disabled={!selectedFile} loading={uploadDocMutation.isPending}>
                  <Upload className="h-4 w-4" /> Upload
                </Button>
              </form>
            )}

            {docs.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-4 text-center">No documents uploaded for this employee.</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {docs.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                      <FileText className="h-4 w-4 text-[#DC2626]" />
                      <div>
                        <p className="text-sm font-medium text-[#252525] dark:text-white">{doc.title}</p>
                        <p className="text-xs text-[#6B7280]">
                          {doc.fileName} · {formatFileSize(doc.fileSize)} · {formatDate(doc.uploadedAt)}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        try {
                          const blob = await employeeService.downloadDocument(emp.id, doc.id);
                          triggerBlobDownload(blob, doc.fileName);
                        } catch (err) {
                          showToast(getErrorMessage(err), 'error');
                        }
                      }}
                    >
                      <Download className="h-4 w-4" /> Download
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
};

