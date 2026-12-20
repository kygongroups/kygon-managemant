import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Users, Building2, UserPlus, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { departmentService } from '@/services/departmentService';
import { employeeService } from '@/services/employeeService';
import {
  Button,
  Card,
  CardHeader,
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
import type { Department } from '@/types';

export const DepartmentsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = hasRole('SUPER_ADMIN');
  const canManageMembers = hasRole('SUPER_ADMIN', 'MANAGER');

  const [deptModal, setDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [assignEmployeeId, setAssignEmployeeId] = useState('');
  const [desigModal, setDesigModal] = useState(false);

  const [deptForm, setDeptForm] = useState({
    name: '',
    code: '',
    description: '',
    headEmployeeId: '',
    active: true,
  });

  const [desigForm, setDesigForm] = useState({
    title: '',
    level: 'MID',
    description: '',
  });

  const { data: departments = [], isLoading, error, refetch } = useQuery({
    queryKey: ['departments'],
    queryFn: departmentService.list,
  });

  const { data: designations = [] } = useQuery({
    queryKey: ['designations'],
    queryFn: departmentService.listDesignations,
  });

  const { data: compactEmployees = [] } = useQuery({
    queryKey: ['employees-compact'],
    queryFn: employeeService.listCompact,
  });

  const { data: deptDetail } = useQuery({
    queryKey: ['department-detail', selectedDeptId],
    queryFn: () => departmentService.getById(selectedDeptId!),
    enabled: Boolean(selectedDeptId),
  });

  const saveDeptMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: deptForm.name,
        code: deptForm.code,
        description: deptForm.description || undefined,
        headEmployeeId: deptForm.headEmployeeId || undefined,
        active: deptForm.active,
      };
      return editingDept
        ? departmentService.update(editingDept.id, payload)
        : departmentService.create(payload);
    },
    onSuccess: () => {
      showToast(editingDept ? 'Department updated' : 'Department created', 'success');
      setDeptModal(false);
      setEditingDept(null);
      queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const assignMemberMutation = useMutation({
    mutationFn: () => departmentService.assignMember(selectedDeptId!, assignEmployeeId),
    onSuccess: () => {
      showToast('Employee assigned to department', 'success');
      setAssignEmployeeId('');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['department-detail', selectedDeptId] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const createDesigMutation = useMutation({
    mutationFn: () => departmentService.createDesignation(desigForm),
    onSuccess: () => {
      showToast('Designation created', 'success');
      setDesigModal(false);
      setDesigForm({ title: '', level: 'MID', description: '' });
      queryClient.invalidateQueries({ queryKey: ['designations'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const deleteDesigMutation = useMutation({
    mutationFn: departmentService.deleteDesignation,
    onSuccess: () => {
      showToast('Designation deleted', 'success');
      queryClient.invalidateQueries({ queryKey: ['designations'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const openCreate = () => {
    setEditingDept(null);
    setDeptForm({ name: '', code: '', description: '', headEmployeeId: '', active: true });
    setDeptModal(true);
  };

  const openEdit = (d: Department) => {
    setEditingDept(d);
    setDeptForm({
      name: d.name,
      code: d.code,
      description: d.description || '',
      headEmployeeId: d.headEmployeeId || '',
      active: d.active,
    });
    setDeptModal(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Departments & Designations"
        subtitle="Organize company divisions, department heads, members, and job titles."
        actions={
          isAdmin && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setDesigModal(true)}>
                <Plus className="h-4 w-4" /> Add Designation
              </Button>
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> New Department
              </Button>
            </div>
          )
        }
      />

      {isLoading ? (
        <LoadingState label="Loading departments..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : departments.length === 0 ? (
        <EmptyState
          title="No departments yet"
          description="Create your first company department to structure teams and projects."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((d) => (
            <Card key={d.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block rounded bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-bold text-[#DC2626]">
                      {d.code}
                    </span>
                    <h3 className="mt-2 text-base font-bold text-[#252525] dark:text-white">{d.name}</h3>
                  </div>
                  <StatusBadge value={d.active ? 'ACTIVE' : 'INACTIVE'} />
                </div>
                <p className="mt-2 text-xs text-[#6B7280] line-clamp-2">{d.description || 'No description'}</p>
                <div className="mt-4 space-y-1.5 border-t border-[#E5E7EB] pt-3 text-xs dark:border-[#2E3038]">
                  <p className="flex items-center justify-between">
                    <span className="text-[#6B7280]">Department Head</span>
                    <span className="font-semibold text-[#252525] dark:text-gray-200">{d.headEmployeeName || 'Unassigned'}</span>
                  </p>
                  <p className="flex items-center justify-between">
                    <span className="text-[#6B7280] flex items-center gap-1"><Users className="h-3.5 w-3.5" /> Members</span>
                    <span className="font-semibold text-[#252525] dark:text-gray-200">{d.memberCount}</span>
                  </p>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => setSelectedDeptId(d.id)}>
                  View Members
                </Button>
                {isAdmin && (
                  <Button variant="ghost" size="sm" onClick={() => openEdit(d)}>
                    Edit
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Designations Section */}
      <Card>
        <CardHeader
          title="Job Designations"
          subtitle="Standardized roles and seniority bands across Kygon"
          action={
            isAdmin && (
              <Button variant="secondary" size="sm" onClick={() => setDesigModal(true)}>
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            )
          }
        />
        <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
          {designations.map((desig) => (
            <div key={desig.id} className="flex items-center justify-between px-5 py-3">
              <div>
                <p className="text-sm font-semibold text-[#252525] dark:text-white">{desig.title}</p>
                <p className="text-xs text-[#6B7280]">{desig.description || 'No description'}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded bg-[#F3F4F6] px-2 py-0.5 text-xs font-medium text-[#252525] dark:bg-gray-800 dark:text-gray-200">
                  {desig.level || 'STANDARD'}
                </span>
                {isAdmin && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteDesigMutation.mutate(desig.id)}
                    aria-label="Delete designation"
                  >
                    <Trash2 className="h-4 w-4 text-[#991B1B]" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Department Members Modal */}
      <Modal
        open={Boolean(selectedDeptId)}
        onClose={() => setSelectedDeptId(null)}
        title={deptDetail?.name || 'Department Members'}
        subtitle={deptDetail ? `Code: ${deptDetail.code} · Head: ${deptDetail.headEmployeeName || 'Unassigned'}` : ''}
      >
        {deptDetail ? (
          <div className="space-y-4">
            {canManageMembers && (
              <div className="flex gap-2">
                <Select value={assignEmployeeId} onChange={(e) => setAssignEmployeeId(e.target.value)}>
                  <option value="">Assign employee to department...</option>
                  {compactEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </option>
                  ))}
                </Select>
                <Button
                  disabled={!assignEmployeeId}
                  loading={assignMemberMutation.isPending}
                  onClick={() => assignMemberMutation.mutate()}
                >
                  <UserPlus className="h-4 w-4" /> Assign
                </Button>
              </div>
            )}
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
              {deptDetail.members.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6B7280]">No members assigned to this department yet.</p>
              ) : (
                deptDetail.members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="text-sm font-medium text-[#252525] dark:text-white">{m.fullName}</p>
                      <p className="text-xs text-[#6B7280]">{m.employeeCode} · {m.email}</p>
                    </div>
                    <StatusBadge value={m.employmentStatus} />
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <LoadingState label="Loading members..." />
        )}
      </Modal>

      {/* Create/Edit Department Modal */}
      <Modal
        open={deptModal}
        onClose={() => setDeptModal(false)}
        title={editingDept ? 'Edit Department' : 'Create Department'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveDeptMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Department Name *</Label>
              <Input required value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} />
            </div>
            <div>
              <Label>Code *</Label>
              <Input required placeholder="ENG" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Department Head</Label>
            <Select value={deptForm.headEmployeeId} onChange={(e) => setDeptForm({ ...deptForm, headEmployeeId: e.target.value })}>
              <option value="">Unassigned</option>
              {compactEmployees.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Description</Label>
            <Textarea value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDeptModal(false)}>Cancel</Button>
            <Button type="submit" loading={saveDeptMutation.isPending}>
              <Building2 className="h-4 w-4" /> Save
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Designation Modal */}
      <Modal open={desigModal} onClose={() => setDesigModal(false)} title="Add Designation">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createDesigMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Title *</Label>
            <Input required value={desigForm.title} onChange={(e) => setDesigForm({ ...desigForm, title: e.target.value })} />
          </div>
          <div>
            <Label>Level</Label>
            <Select value={desigForm.level} onChange={(e) => setDesigForm({ ...desigForm, level: e.target.value })}>
              <option value="JUNIOR">Junior</option>
              <option value="MID">Mid</option>
              <option value="SENIOR">Senior</option>
              <option value="MANAGER">Manager</option>
              <option value="EXECUTIVE">Executive</option>
            </Select>
          </div>
          <div>
            <Label>Description</Label>
            <Textarea value={desigForm.description} onChange={(e) => setDesigForm({ ...desigForm, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDesigModal(false)}>Cancel</Button>
            <Button type="submit" loading={createDesigMutation.isPending}>Create</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

