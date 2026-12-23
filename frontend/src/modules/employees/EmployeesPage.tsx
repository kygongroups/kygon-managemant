import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Eye, UserCheck, UserX, ArrowUpDown, ChevronLeft, ChevronRight, Send, Wallet } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { employeeService } from '@/services/employeeService';
import { departmentService } from '@/services/departmentService';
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
  PasswordInput,
  Select,
  Textarea,
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  AddEditEmployeePayoutModal,
  ManageEmployeePayoutsModal,
  SendEmployeePayoutModal,
  type PayoutEmployeeTarget,
} from '@/modules/employees/EmployeePayoutModals';
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/format';
import type { Employee } from '@/types';

export const EmployeesPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = hasRole('SUPER_ADMIN');

  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [addPayoutTarget, setAddPayoutTarget] = useState<PayoutEmployeeTarget | null>(null);
  const [managePayoutTarget, setManagePayoutTarget] = useState<PayoutEmployeeTarget | null>(null);
  const [sendPendingTarget, setSendPendingTarget] = useState<PayoutEmployeeTarget | null>(null);

  const [form, setForm] = useState({
    employeeCode: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    departmentId: '',
    designationId: '',
    reportingManagerId: '',
    joiningDate: new Date().toISOString().slice(0, 10),
    employmentStatus: 'ACTIVE',
    employmentType: 'FULL_TIME',
    salary: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    workHistory: '',
    leaveBalance: '20',
    createUserAccount: true,
    role: 'EMPLOYEE',
    initialPassword: '',
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['employees', search, departmentId, status, page, sortBy, sortDir],
    queryFn: () =>
      employeeService.list({
        search: search || undefined,
        departmentId: departmentId || undefined,
        status: status || undefined,
        page,
        size: 12,
        sortBy,
        sortDir,
      }),
  });

  const { data: departments = [] } = useQuery({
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

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        employeeCode: form.employeeCode || undefined,
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        phone: form.phone || undefined,
        departmentId: form.departmentId || undefined,
        designationId: form.designationId || undefined,
        reportingManagerId: form.reportingManagerId || undefined,
        joiningDate: form.joiningDate,
        employmentStatus: form.employmentStatus,
        employmentType: form.employmentType,
        salary: form.salary ? Number(form.salary) : undefined,
        address: form.address || undefined,
        emergencyContactName: form.emergencyContactName || undefined,
        emergencyContactPhone: form.emergencyContactPhone || undefined,
        workHistory: form.workHistory || undefined,
        leaveBalance: form.leaveBalance ? Number(form.leaveBalance) : 20,
        createUserAccount: form.createUserAccount,
        role: form.role,
        initialPassword: form.initialPassword || undefined,
      };
      if (editing) {
        return employeeService.update(editing.id, payload);
      }
      return employeeService.create(payload);
    },
    onSuccess: () => {
      showToast(editing ? 'Employee updated' : 'Employee created', 'success');
      setModalOpen(false);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['employees-compact'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: string }) =>
      employeeService.updateStatus(id, nextStatus),
    onSuccess: () => {
      showToast('Employee status updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      employeeCode: '',
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      departmentId: '',
      designationId: '',
      reportingManagerId: '',
      joiningDate: new Date().toISOString().slice(0, 10),
      employmentStatus: 'ACTIVE',
      employmentType: 'FULL_TIME',
      salary: '',
      address: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      workHistory: '',
      leaveBalance: '20',
      createUserAccount: true,
      role: 'EMPLOYEE',
      initialPassword: '',
    });
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setForm({
      employeeCode: emp.employeeCode,
      firstName: emp.firstName,
      lastName: emp.lastName,
      email: emp.email,
      phone: emp.phone || '',
      departmentId: emp.departmentId || '',
      designationId: emp.designationId || '',
      reportingManagerId: emp.reportingManagerId || '',
      joiningDate: emp.joiningDate,
      employmentStatus: emp.employmentStatus,
      employmentType: emp.employmentType,
      salary: emp.salary != null ? String(emp.salary) : '',
      address: emp.address || '',
      emergencyContactName: emp.emergencyContactName || '',
      emergencyContactPhone: emp.emergencyContactPhone || '',
      workHistory: emp.workHistory || '',
      leaveBalance: String(emp.leaveBalance ?? 20),
      createUserAccount: false,
      role: 'EMPLOYEE',
      initialPassword: '',
    });
    setModalOpen(true);
  };

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Directory"
        subtitle="Manage Kygon staff profiles, reporting hierarchy, and onboarding."
        actions={
          isAdmin && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add Employee
            </Button>
          )
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
            <Input
              placeholder="Search by name, email, or code (KYG-001)..."
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <Select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="ON_LEAVE">On Leave</option>
            <option value="INACTIVE">Inactive</option>
            <option value="TERMINATED">Terminated</option>
          </Select>
        </div>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading employees..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : !data || data.content.length === 0 ? (
        <EmptyState
          title="No employees found"
          description="Try clearing your search filters or onboard a new employee."
          action={
            isAdmin ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add Employee
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase tracking-wider text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('employeeCode')}>
                    <span className="inline-flex items-center gap-1">Code <ArrowUpDown className="h-3 w-3" /></span>
                  </th>
                  <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('firstName')}>
                    <span className="inline-flex items-center gap-1">Employee <ArrowUpDown className="h-3 w-3" /></span>
                  </th>
                  <th className="px-4 py-3">Department & Role</th>
                  <th className="px-4 py-3">Manager</th>
                  <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('joiningDate')}>
                    <span className="inline-flex items-center gap-1">Joined <ArrowUpDown className="h-3 w-3" /></span>
                  </th>
                  {isAdmin && <th className="px-3 py-3 text-right whitespace-nowrap">Paid</th>}
                  {isAdmin && <th className="px-3 py-3 text-right whitespace-nowrap">Pending Payout</th>}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {data.content.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#DC2626] whitespace-nowrap">{emp.employeeCode}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#252525] dark:text-white">{emp.fullName}</p>
                      <p className="text-xs text-[#6B7280]">{emp.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-[#252525] dark:text-gray-200">{emp.departmentName || 'Unassigned'}</p>
                      <p className="text-xs text-[#6B7280]">{emp.designationTitle || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{emp.reportingManagerName || '—'}</td>
                    <td className="px-4 py-3 text-xs text-[#6B7280] whitespace-nowrap">{formatDate(emp.joiningDate)}</td>
                    {isAdmin && (
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <p className="text-xs font-bold text-emerald-600">{formatCurrency(emp.paidAmount ?? 0)}</p>
                        <p className="text-[11px] text-[#6B7280]">Earned: {formatCurrency(emp.totalEarned ?? 0)}</p>
                      </td>
                    )}
                    {isAdmin && (
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <p className={`text-xs font-bold ${(emp.pendingPayoutAmount ?? 0) > 0 ? 'text-amber-600' : 'text-[#6B7280]'}`}>
                          {formatCurrency(emp.pendingPayoutAmount ?? 0)}
                        </p>
                        {(emp.payoutCount ?? 0) > 0 && (
                          <p className="text-[11px] text-[#6B7280]">
                            {emp.payoutCount} record{emp.payoutCount === 1 ? '' : 's'}
                          </p>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge value={emp.employmentStatus} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        {isAdmin && (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              className="px-2.5"
                              title="Add Pending or Paid payout"
                              onClick={() =>
                                setAddPayoutTarget({
                                  id: emp.id,
                                  employeeCode: emp.employeeCode,
                                  fullName: emp.fullName,
                                  pendingPayoutAmount: emp.pendingPayoutAmount,
                                })
                              }
                            >
                              + Pay
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              className="px-2.5"
                              title="Edit & manage employee payouts"
                              onClick={() =>
                                setManagePayoutTarget({
                                  id: emp.id,
                                  employeeCode: emp.employeeCode,
                                  fullName: emp.fullName,
                                  pendingPayoutAmount: emp.pendingPayoutAmount,
                                })
                              }
                            >
                              <Wallet className="h-3.5 w-3.5 text-[#DC2626]" /> Edit Pay
                            </Button>
                            {(emp.pendingPayoutAmount ?? 0) > 0 && (
                              <Button
                                size="sm"
                                className="px-2.5"
                                title="Mark pending payout as Sent / Paid"
                                onClick={() =>
                                  setSendPendingTarget({
                                    id: emp.id,
                                    employeeCode: emp.employeeCode,
                                    fullName: emp.fullName,
                                    pendingPayoutAmount: emp.pendingPayoutAmount,
                                  })
                                }
                              >
                                <Send className="h-3.5 w-3.5" /> Send
                              </Button>
                            )}
                          </>
                        )}
                        <Link to={`/employees/${emp.id}`}>
                          <Button variant="ghost" size="sm" title="View profile">
                            <Eye className="h-4 w-4" />
                          </Button>
                        </Link>
                        {isAdmin && (
                          <>
                            <Button variant="secondary" size="sm" onClick={() => openEdit(emp)}>
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title={emp.employmentStatus === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                              onClick={() =>
                                statusMutation.mutate({
                                  id: emp.id,
                                  nextStatus: emp.employmentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                                })
                              }
                            >
                              {emp.employmentStatus === 'ACTIVE' ? (
                                <UserX className="h-4 w-4 text-[#991B1B]" />
                              ) : (
                                <UserCheck className="h-4 w-4 text-emerald-600" />
                              )}
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-[#E5E7EB] px-4 py-3 text-xs text-[#6B7280] dark:border-[#2E3038]">
            <span>
              Page {data.page + 1} of {Math.max(1, data.totalPages)} · {data.totalElements} employees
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
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.fullName}` : 'Add New Employee'}
        subtitle="Creates employee record and optional Kygon login credentials."
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>First Name *</Label>
              <Input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </div>
            <div>
              <Label>Last Name *</Label>
              <Input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            </div>
            <div>
              <Label>Work Email *</Label>
              <Input
                type="email"
                required
                disabled={Boolean(editing)}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label>Employee Code (auto if blank)</Label>
              <Input
                disabled={Boolean(editing)}
                placeholder="KYG-004"
                value={form.employeeCode}
                onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
              />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <Label>Joining Date *</Label>
              <Input
                type="date"
                required
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
              />
            </div>
            <div>
              <Label>Department</Label>
              <Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Designation</Label>
              <Select value={form.designationId} onChange={(e) => setForm({ ...form, designationId: e.target.value })}>
                <option value="">Select designation</option>
                {designations.map((d) => (
                  <option key={d.id} value={d.id}>{d.title}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Reporting Manager</Label>
              <Select value={form.reportingManagerId} onChange={(e) => setForm({ ...form, reportingManagerId: e.target.value })}>
                <option value="">None</option>
                {compactEmployees
                  .filter((e) => e.id !== editing?.id)
                  .map((e) => (
                    <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
                  ))}
              </Select>
            </div>
            <div>
              <Label>Employment Type</Label>
              <Select value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value })}>
                <option value="FULL_TIME">Full Time</option>
                <option value="PART_TIME">Part Time</option>
                <option value="CONTRACT">Contract</option>
              </Select>
            </div>
            <div>
              <Label>Annual Salary (Admin Restricted)</Label>
              <Input type="number" step="0.01" value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} />
            </div>
            <div>
              <Label>Leave Balance (Days)</Label>
              <Input type="number" value={form.leaveBalance} onChange={(e) => setForm({ ...form, leaveBalance: e.target.value })} />
            </div>
            <div>
              <Label>Emergency Contact Name</Label>
              <Input value={form.emergencyContactName} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} />
            </div>
            <div>
              <Label>Emergency Contact Phone</Label>
              <Input value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} />
            </div>
          </div>

          <div>
            <Label>Address</Label>
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>

          <div>
            <Label>Work History & Skills</Label>
            <Textarea value={form.workHistory} onChange={(e) => setForm({ ...form, workHistory: e.target.value })} />
          </div>

          {!editing && (
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-3 dark:border-[#2E3038] dark:bg-[#16171B]">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#252525] dark:text-white">
                <input
                  type="checkbox"
                  checked={form.createUserAccount}
                  onChange={(e) => setForm({ ...form, createUserAccount: e.target.checked })}
                  className="accent-[#DC2626]"
                />
                Create system login account for this employee
              </label>
              {form.createUserAccount && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Access Role</Label>
                    <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                      <option value="EMPLOYEE">Employee</option>
                      <option value="MANAGER">Manager</option>
                      <option value="SUPER_ADMIN">Super Admin</option>
                    </Select>
                  </div>
                  <div>
                    <Label>Initial Password (default Kygon@2026)</Label>
                    <PasswordInput
                      placeholder="Leave blank for Kygon@2026"
                      value={form.initialPassword}
                      onChange={(e) => setForm({ ...form, initialPassword: e.target.value })}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saveMutation.isPending}>
              {editing ? 'Save Changes' : 'Create Employee'}
            </Button>
          </div>
        </form>
      </Modal>

      <AddEditEmployeePayoutModal
        employee={addPayoutTarget}
        onClose={() => setAddPayoutTarget(null)}
      />

      <ManageEmployeePayoutsModal
        employee={managePayoutTarget}
        onClose={() => setManagePayoutTarget(null)}
      />

      <SendEmployeePayoutModal
        employee={sendPendingTarget}
        onClose={() => setSendPendingTarget(null)}
      />
    </div>
  );
};

