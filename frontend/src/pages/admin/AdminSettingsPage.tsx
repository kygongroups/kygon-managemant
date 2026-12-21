import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Shield, Users, Upload } from 'lucide-react';
import { adminService } from '@/services/adminService';
import { useToast } from '@/contexts/ToastContext';
import {
  Button,
  Card,
  CardHeader,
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
import { formatDateTime, formatLabel, getErrorMessage } from '@/utils/format';
import type { RoleDto } from '@/types';

export const AdminSettingsPage: React.FC = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'company' | 'users' | 'roles'>('company');
  const [userModal, setUserModal] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const [companyForm, setCompanyForm] = useState({
    name: 'Kygon',
    legalName: '',
    email: '',
    phone: '',
    website: '',
    address: '',
    taxId: '',
    currencyCode: 'INR',
    timezone: 'Asia/Kolkata',
    fiscalYearStartMonth: '1',
  });

  const [userForm, setUserForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'EMPLOYEE',
  });

  const { data: company, isLoading, error, refetch } = useQuery({
    queryKey: ['company-profile'],
    queryFn: adminService.getCompany,
  });

  useEffect(() => {
    if (company) {
      setCompanyForm({
        name: company.name || 'Kygon',
        legalName: company.legalName || '',
        email: company.email || '',
        phone: company.phone || '',
        website: company.website || '',
        address: company.address || '',
        taxId: company.taxId || '',
        currencyCode: company.currencyCode || 'INR',
        timezone: company.timezone || 'Asia/Kolkata',
        fiscalYearStartMonth: String(company.fiscalYearStartMonth || 1),
      });
    }
  }, [company]);

  const { data: usersPage } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => adminService.listUsers(0, 100),
  });

  const { data: roles = [] } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: adminService.listRoles,
  });

  const { data: permissions = [] } = useQuery({
    queryKey: ['admin-permissions'],
    queryFn: adminService.listPermissions,
  });

  const updateCompanyMutation = useMutation({
    mutationFn: () =>
      adminService.updateCompany({
        ...companyForm,
        fiscalYearStartMonth: Number(companyForm.fiscalYearStartMonth),
      }),
    onSuccess: () => {
      showToast('Company configuration saved', 'success');
      queryClient.invalidateQueries({ queryKey: ['company-profile'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const uploadLogoMutation = useMutation({
    mutationFn: () => adminService.uploadCompanyLogo(logoFile!),
    onSuccess: () => {
      showToast('Company logo updated', 'success');
      setLogoFile(null);
      queryClient.invalidateQueries({ queryKey: ['company-profile'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      adminService.createUser({
        fullName: userForm.fullName,
        email: userForm.email,
        phone: userForm.phone || undefined,
        password: userForm.password,
        roles: [userForm.role],
      }),
    onSuccess: () => {
      showToast('User account created', 'success');
      setUserModal(false);
      setUserForm({ fullName: '', email: '', phone: '', password: '', role: 'EMPLOYEE' });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const toggleUserStatusMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => adminService.toggleUserStatus(id, active),
    onSuccess: () => {
      showToast('User account status updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const updateRolePermsMutation = useMutation({
    mutationFn: ({ roleId, perms }: { roleId: string; perms: string[] }) =>
      adminService.updateRolePermissions(roleId, perms),
    onSuccess: () => {
      showToast('Role permissions updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-roles'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const togglePermission = (role: RoleDto, code: string) => {
    const next = role.permissions.includes(code)
      ? role.permissions.filter((p) => p !== code)
      : [...role.permissions, code];
    updateRolePermsMutation.mutate({ roleId: role.id, perms: next });
  };

  if (isLoading) return <LoadingState label="Loading system settings..." />;
  if (error) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;

  const users = usersPage?.content || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administration & System Settings"
        subtitle="Configure Kygon company profile, financial defaults, user accounts, and RBAC permission matrices."
      />

      <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-0.5 dark:border-[#2E3038] dark:bg-[#1D1E22]">
        <button
          onClick={() => setTab('company')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium ${
            tab === 'company' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" /> Company & Finance
        </button>
        <button
          onClick={() => setTab('users')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium ${
            tab === 'users' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'
          }`}
        >
          <Users className="h-3.5 w-3.5" /> Users ({users.length})
        </button>
        <button
          onClick={() => setTab('roles')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium ${
            tab === 'roles' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'
          }`}
        >
          <Shield className="h-3.5 w-3.5" /> Roles & Permissions
        </button>
      </div>

      {tab === 'company' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Company Profile & Configuration" />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateCompanyMutation.mutate();
              }}
              className="p-5 space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label>Brand Name *</Label>
                  <Input required value={companyForm.name} onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })} />
                </div>
                <div>
                  <Label>Legal Entity Name</Label>
                  <Input value={companyForm.legalName} onChange={(e) => setCompanyForm({ ...companyForm, legalName: e.target.value })} />
                </div>
                <div>
                  <Label>Corporate Email</Label>
                  <Input type="email" value={companyForm.email} onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })} />
                </div>
                <div>
                  <Label>Phone</Label>
                  <Input value={companyForm.phone} onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })} />
                </div>
                <div>
                  <Label>Website</Label>
                  <Input value={companyForm.website} onChange={(e) => setCompanyForm({ ...companyForm, website: e.target.value })} />
                </div>
                <div>
                  <Label>Tax / VAT ID</Label>
                  <Input value={companyForm.taxId} onChange={(e) => setCompanyForm({ ...companyForm, taxId: e.target.value })} />
                </div>
                <div>
                  <Label>Default Currency</Label>
                  <Select value={companyForm.currencyCode} onChange={(e) => setCompanyForm({ ...companyForm, currencyCode: e.target.value })}>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </Select>
                </div>
                <div>
                  <Label>Company Timezone</Label>
                  <Select value={companyForm.timezone} onChange={(e) => setCompanyForm({ ...companyForm, timezone: e.target.value })}>
                    <option value="Asia/Kolkata">Asia/Kolkata</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York</option>
                    <option value="Europe/London">Europe/London</option>
                    <option value="Asia/Singapore">Asia/Singapore</option>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Registered Address</Label>
                <Textarea value={companyForm.address} onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })} />
              </div>
              <div className="flex justify-end">
                <Button type="submit" loading={updateCompanyMutation.isPending}>Save Configuration</Button>
              </div>
            </form>
          </Card>

          <Card>
            <CardHeader title="Brand Logo" subtitle="Official Red + White identity" />
            <div className="p-5 space-y-4">
              <div className="rounded-lg border border-dashed border-[#E5E7EB] p-6 text-center dark:border-[#2E3038]">
                <p className="text-xs font-semibold text-[#252525] dark:text-white">Current Logo Path</p>
                <p className="mt-1 text-xs text-[#6B7280] break-all">{company?.logoUrl || 'Default Kygon Emblem'}</p>
              </div>
              <Input type="file" accept="image/*" onChange={(e) => setLogoFile(e.target.files?.[0] || null)} />
              <Button
                className="w-full"
                disabled={!logoFile}
                loading={uploadLogoMutation.isPending}
                onClick={() => uploadLogoMutation.mutate()}
              >
                <Upload className="h-4 w-4" /> Upload Company Logo
              </Button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'users' && (
        <Card className="overflow-hidden">
          <CardHeader
            title="User Accounts"
            action={
              <Button size="sm" onClick={() => setUserModal(true)}>
                <Plus className="h-4 w-4" /> Add User
              </Button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3">Name & Email</th>
                  <th className="px-4 py-3">Roles</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#252525] dark:text-white">{u.fullName}</p>
                      <p className="text-xs text-[#6B7280]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <StatusBadge key={r} value={r} />
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{formatDateTime(u.lastLoginAt)}</td>
                    <td className="px-4 py-3"><StatusBadge value={u.active ? 'ACTIVE' : 'INACTIVE'} /></td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => toggleUserStatusMutation.mutate({ id: u.id, active: !u.active })}
                      >
                        {u.active ? 'Disable' : 'Enable'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'roles' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {roles.map((role) => (
            <Card key={role.id}>
              <CardHeader title={formatLabel(role.name)} subtitle={role.description} />
              <div className="p-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {permissions.map((perm) => {
                  const checked = role.permissions.includes(perm.code);
                  return (
                    <label
                      key={perm.id}
                      className="flex items-start gap-2.5 rounded-lg border border-[#E5E7EB] p-2.5 text-xs hover:border-[#DC2626] cursor-pointer dark:border-[#2E3038]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={role.name === 'SUPER_ADMIN'}
                        onChange={() => togglePermission(role, perm.code)}
                        className="mt-0.5 accent-[#DC2626]"
                      />
                      <div>
                        <p className="font-semibold text-[#252525] dark:text-white">{perm.code}</p>
                        <p className="text-[11px] text-[#6B7280]">{perm.description}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Create User Account">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createUserMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Full Name *</Label>
            <Input required value={userForm.fullName} onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })} />
          </div>
          <div>
            <Label>Email *</Label>
            <Input type="email" required value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Password *</Label>
              <PasswordInput required minLength={8} value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
            </div>
            <div>
              <Label>Role *</Label>
              <Select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
                <option value="SUPER_ADMIN">Super Admin</option>
                <option value="MANAGER">Manager</option>
                <option value="EMPLOYEE">Employee</option>
                <option value="CLIENT">Client</option>
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUserModal(false)}>Cancel</Button>
            <Button type="submit" loading={createUserMutation.isPending}>Create User</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

