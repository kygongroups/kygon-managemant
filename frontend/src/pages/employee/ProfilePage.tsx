import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, UserCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { authService } from '@/services/authService';
import { employeeService } from '@/services/employeeService';
import { Button, Card, CardHeader, Input, Label, PageHeader } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDate, getErrorMessage } from '@/utils/format';

export const ProfilePage: React.FC = () => {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isInternal = hasRole('SUPER_ADMIN', 'MANAGER', 'EMPLOYEE');

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [contactForm, setContactForm] = useState({
    phone: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
  });

  const { data: myEmp } = useQuery({
    queryKey: ['my-employee-profile'],
    queryFn: employeeService.me,
    enabled: isInternal,
  });

  useEffect(() => {
    if (myEmp) {
      setContactForm({
        phone: myEmp.phone || '',
        address: myEmp.address || '',
        emergencyContactName: myEmp.emergencyContactName || '',
        emergencyContactPhone: myEmp.emergencyContactPhone || '',
      });
    }
  }, [myEmp]);

  const updateContactMutation = useMutation({
    mutationFn: () =>
      employeeService.update(myEmp!.id, {
        firstName: myEmp!.firstName,
        lastName: myEmp!.lastName,
        email: myEmp!.email,
        joiningDate: myEmp!.joiningDate,
        ...contactForm,
      }),
    onSuccess: () => {
      showToast('Personal contact details updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['my-employee-profile'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const changePassMutation = useMutation({
    mutationFn: () => authService.changePassword(passwords.currentPassword, passwords.newPassword),
    onSuccess: () => {
      showToast('Password updated successfully', 'success');
      setPasswords({ currentPassword: '', newPassword: '' });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile & Security" subtitle="Manage your Kygon identity, contact details, and password." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Account Overview" />
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FEE2E2] text-lg font-bold text-[#DC2626]">
                {user?.fullName.charAt(0).toUpperCase()}
              </div>
              <div>
                <h3 className="text-base font-bold text-[#252525] dark:text-white">{user?.fullName}</h3>
                <p className="text-xs text-[#6B7280]">{user?.email}</p>
                <div className="mt-1.5 flex gap-1.5">
                  {user?.roles.map((r) => (
                    <StatusBadge key={r} value={r} />
                  ))}
                </div>
              </div>
            </div>

            {myEmp && (
              <div className="border-t border-[#E5E7EB] pt-4 space-y-4 dark:border-[#2E3038]">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[#6B7280]">Employee Code</p>
                    <p className="font-semibold text-[#DC2626]">{myEmp.employeeCode}</p>
                  </div>
                  <div>
                    <p className="text-[#6B7280]">Department</p>
                    <p className="font-semibold">{myEmp.departmentName || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[#6B7280]">Designation</p>
                    <p className="font-semibold">{myEmp.designationTitle || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[#6B7280]">Joined</p>
                    <p className="font-semibold">{formatDate(myEmp.joiningDate)}</p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateContactMutation.mutate();
                  }}
                  className="space-y-3 border-t border-[#E5E7EB] pt-4 dark:border-[#2E3038]"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Phone</Label>
                      <Input value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} />
                    </div>
                    <div>
                      <Label>Address</Label>
                      <Input value={contactForm.address} onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })} />
                    </div>
                    <div>
                      <Label>Emergency Contact Name</Label>
                      <Input value={contactForm.emergencyContactName} onChange={(e) => setContactForm({ ...contactForm, emergencyContactName: e.target.value })} />
                    </div>
                    <div>
                      <Label>Emergency Contact Phone</Label>
                      <Input value={contactForm.emergencyContactPhone} onChange={(e) => setContactForm({ ...contactForm, emergencyContactPhone: e.target.value })} />
                    </div>
                  </div>
                  <Button type="submit" size="sm" loading={updateContactMutation.isPending}>
                    <UserCheck className="h-4 w-4" /> Save Contact Info
                  </Button>
                </form>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Change Password" subtitle="Minimum 8 characters required" />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              changePassMutation.mutate();
            }}
            className="p-5 space-y-4"
          >
            <div>
              <Label>Current Password *</Label>
              <Input
                type="password"
                required
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
              />
            </div>
            <div>
              <Label>New Password *</Label>
              <Input
                type="password"
                required
                minLength={8}
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
              />
            </div>
            <Button type="submit" loading={changePassMutation.isPending}>
              <KeyRound className="h-4 w-4" /> Update Password
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};

