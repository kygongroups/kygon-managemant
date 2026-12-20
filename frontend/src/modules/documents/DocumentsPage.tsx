import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload, Download, Search, FileText, History, Archive } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { documentService } from '@/services/documentService';
import { projectService } from '@/services/projectService';
import { clientService } from '@/services/clientService';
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
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDateTime, formatFileSize, formatLabel, getErrorMessage, triggerBlobDownload } from '@/utils/format';
import type { DocumentItem } from '@/types';

const CATEGORIES = ['EMPLOYEE', 'PROJECT', 'CLIENT', 'AGREEMENT', 'PROPOSAL', 'INVOICE', 'COMPANY'];

export const DocumentsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const canUpload = hasRole('SUPER_ADMIN', 'MANAGER', 'EMPLOYEE');
  const canArchive = hasRole('SUPER_ADMIN', 'MANAGER');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [uploadModal, setUploadModal] = useState(false);
  const [versionModalDoc, setVersionModalDoc] = useState<DocumentItem | null>(null);
  const [newVersionFile, setNewVersionFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    title: '',
    category: 'COMPANY',
    entityType: '',
    entityId: '',
    accessScope: 'INTERNAL',
    file: null as File | null,
  });

  const { data: documents = [], isLoading, error, refetch } = useQuery({
    queryKey: ['documents', category, showArchived, search],
    queryFn: () =>
      documentService.list({
        category: category || undefined,
        archived: showArchived,
        search: search || undefined,
      }),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-docs'],
    queryFn: () => projectService.list(),
    enabled: canUpload,
  });

  const { data: clients = [] } = useQuery({
    queryKey: ['clients-docs'],
    queryFn: () => clientService.list(),
    enabled: hasRole('SUPER_ADMIN', 'MANAGER'),
  });

  const { data: versions = [] } = useQuery({
    queryKey: ['doc-versions', versionModalDoc?.id],
    queryFn: () => documentService.versions(versionModalDoc!.id),
    enabled: Boolean(versionModalDoc),
  });

  const uploadMutation = useMutation({
    mutationFn: () =>
      documentService.upload({
        title: form.title,
        category: form.category,
        entityType: form.entityType || undefined,
        entityId: form.entityId || undefined,
        accessScope: form.accessScope,
        file: form.file!,
      }),
    onSuccess: () => {
      showToast('Document uploaded securely', 'success');
      setUploadModal(false);
      setForm({ title: '', category: 'COMPANY', entityType: '', entityId: '', accessScope: 'INTERNAL', file: null });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const uploadVersionMutation = useMutation({
    mutationFn: () => documentService.uploadVersion(versionModalDoc!.id, newVersionFile!),
    onSuccess: () => {
      showToast('New version uploaded', 'success');
      setNewVersionFile(null);
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['doc-versions', versionModalDoc?.id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) => documentService.archive(id, archived),
    onSuccess: () => {
      showToast('Document status updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document Vault"
        subtitle="Role-scoped private object storage with version history and audit logging."
        actions={
          canUpload && (
            <Button onClick={() => setUploadModal(true)}>
              <Upload className="h-4 w-4" /> Upload Document
            </Button>
          )
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
            <Input placeholder="Search documents by title..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{formatLabel(c)}</option>
            ))}
          </Select>
          <label className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs font-medium dark:border-[#343742]">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-[#DC2626]"
            />
            Show Archived
          </label>
        </div>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading documents..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : documents.length === 0 ? (
        <EmptyState
          title="No documents available"
          description="Upload agreements, proposals, invoices, or project deliverables."
          action={canUpload ? <Button onClick={() => setUploadModal(true)}><Upload className="h-4 w-4" /> Upload Document</Button> : undefined}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Access</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 text-[#DC2626] shrink-0" />
                        <div>
                          <p className="font-semibold text-[#252525] dark:text-white">{doc.title}</p>
                          <p className="text-xs text-[#6B7280]">{doc.fileName} · by {doc.uploadedByName}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs"><StatusBadge value={doc.category} /></td>
                    <td className="px-4 py-3 text-xs">{formatLabel(doc.accessScope)}</td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#DC2626]">v{doc.currentVersion}</td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{formatFileSize(doc.fileSize)}</td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{formatDateTime(doc.updatedAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            try {
                              const blob = await documentService.download(doc.id);
                              triggerBlobDownload(blob, doc.fileName || `${doc.title}.bin`);
                            } catch (err) {
                              showToast(getErrorMessage(err), 'error');
                            }
                          }}
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setVersionModalDoc(doc)} title="Version history">
                          <History className="h-4 w-4" />
                        </Button>
                        {canArchive && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => archiveMutation.mutate({ id: doc.id, archived: !doc.archived })}
                            title={doc.archived ? 'Restore' : 'Archive'}
                          >
                            <Archive className="h-4 w-4 text-[#6B7280]" />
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
      )}

      {/* Upload Document Modal */}
      <Modal open={uploadModal} onClose={() => setUploadModal(false)} title="Upload Document">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (form.file) uploadMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Document Title *</Label>
            <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{formatLabel(c)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Access Scope</Label>
              <Select value={form.accessScope} onChange={(e) => setForm({ ...form, accessScope: e.target.value })}>
                <option value="INTERNAL">Internal Only</option>
                <option value="CLIENT_SHARED">Client Shared</option>
                <option value="RESTRICTED">Restricted (Uploader & Admin)</option>
              </Select>
            </div>
          </div>

          {form.accessScope === 'CLIENT_SHARED' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Link To</Label>
                <Select value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value, entityId: '' })}>
                  <option value="">Select scope target</option>
                  <option value="PROJECT">Project</option>
                  <option value="CLIENT">Client</option>
                </Select>
              </div>
              <div>
                <Label>Target Record</Label>
                <Select value={form.entityId} onChange={(e) => setForm({ ...form, entityId: e.target.value })}>
                  <option value="">Select record</option>
                  {form.entityType === 'PROJECT' &&
                    projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                    ))}
                  {form.entityType === 'CLIENT' &&
                    clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.companyName}</option>
                    ))}
                </Select>
              </div>
            </div>
          )}

          <div>
            <Label>File * (Max 20 MB)</Label>
            <Input type="file" required onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUploadModal(false)}>Cancel</Button>
            <Button type="submit" disabled={!form.file} loading={uploadMutation.isPending}>Upload</Button>
          </div>
        </form>
      </Modal>

      {/* Version History Modal */}
      <Modal
        open={Boolean(versionModalDoc)}
        onClose={() => setVersionModalDoc(null)}
        title={`Version History — ${versionModalDoc?.title}`}
      >
        <div className="space-y-4">
          {canUpload && (
            <div className="flex gap-2">
              <Input type="file" onChange={(e) => setNewVersionFile(e.target.files?.[0] || null)} />
              <Button
                size="sm"
                disabled={!newVersionFile}
                loading={uploadVersionMutation.isPending}
                onClick={() => uploadVersionMutation.mutate()}
              >
                Upload New Version
              </Button>
            </div>
          )}
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {versions.map((v) => (
              <div key={v.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-[#252525] dark:text-white">
                    v{v.versionNumber} — {v.fileName}
                  </p>
                  <p className="text-[#6B7280]">
                    {formatFileSize(v.fileSize)} · {v.uploadedByName} · {formatDateTime(v.uploadedAt)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const blob = await documentService.download(versionModalDoc!.id, v.versionNumber);
                    triggerBlobDownload(blob, v.fileName);
                  }}
                >
                  <Download className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
};

