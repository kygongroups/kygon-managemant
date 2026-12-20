import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, LogOut, Plus, CheckCircle, XCircle, Calendar, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { hrService } from '@/services/hrService';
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
  StatCard,
  Textarea,
} from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDate, formatDateTime, getErrorMessage } from '@/utils/format';

export const HrAttendancePage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const canApprove = hasRole('SUPER_ADMIN', 'MANAGER');
  const isAdmin = hasRole('SUPER_ADMIN');

  const [tab, setTab] = useState<'attendance' | 'leaves' | 'holidays'>('attendance');
  const [leaveModal, setLeaveModal] = useState(false);
  const [holidayModal, setHolidayModal] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    leaveType: 'ANNUAL',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [holidayForm, setHolidayForm] = useState({
    name: '',
    holidayDate: '',
    description: '',
  });

  const { data: todayStatus, isLoading, error, refetch } = useQuery({
    queryKey: ['attendance-today'],
    queryFn: hrService.todayAttendance,
  });

  const { data: attendanceHistory = [] } = useQuery({
    queryKey: ['attendance-history'],
    queryFn: () => hrService.listAttendance(),
  });

  const { data: summary } = useQuery({
    queryKey: ['attendance-summary'],
    queryFn: () => hrService.attendanceSummary(),
  });

  const { data: leaves = [] } = useQuery({
    queryKey: ['hr-leaves'],
    queryFn: () => hrService.listLeaves(),
  });

  const { data: holidays = [] } = useQuery({
    queryKey: ['hr-holidays'],
    queryFn: hrService.listHolidays,
  });

  const checkInMutation = useMutation({
    mutationFn: () => hrService.checkIn(),
    onSuccess: () => {
      showToast('Checked in successfully', 'success');
      queryClient.invalidateQueries({ queryKey: ['attendance-today'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-history'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-summary'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const checkOutMutation = useMutation({
    mutationFn: () => hrService.checkOut(),
    onSuccess: () => {
      showToast('Checked out successfully', 'success');
      queryClient.invalidateQueries({ queryKey: ['attendance-today'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-history'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-summary'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const applyLeaveMutation = useMutation({
    mutationFn: () => hrService.applyLeave(leaveForm),
    onSuccess: () => {
      showToast('Leave request submitted', 'success');
      setLeaveModal(false);
      setLeaveForm({
        leaveType: 'ANNUAL',
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
        reason: '',
      });
      queryClient.invalidateQueries({ queryKey: ['hr-leaves'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => hrService.approveLeave(id, 'Approved'),
    onSuccess: () => {
      showToast('Leave approved', 'success');
      queryClient.invalidateQueries({ queryKey: ['hr-leaves'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => hrService.rejectLeave(id, 'Declined due to scheduling'),
    onSuccess: () => {
      showToast('Leave rejected', 'warning');
      queryClient.invalidateQueries({ queryKey: ['hr-leaves'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const createHolidayMutation = useMutation({
    mutationFn: () => hrService.createHoliday(holidayForm),
    onSuccess: () => {
      showToast('Holiday added', 'success');
      setHolidayModal(false);
      setHolidayForm({ name: '', holidayDate: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['hr-holidays'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const deleteHolidayMutation = useMutation({
    mutationFn: hrService.deleteHoliday,
    onSuccess: () => {
      showToast('Holiday removed', 'success');
      queryClient.invalidateQueries({ queryKey: ['hr-holidays'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const myToday = todayStatus?.myAttendance;

  return (
    <div className="space-y-6">
      <PageHeader
        title="HR & Attendance"
        subtitle="Server-timestamped check-in/out, leave management, and company holidays."
        actions={
          <div className="flex flex-wrap gap-2">
            {!myToday?.checkInAt && (
              <Button loading={checkInMutation.isPending} onClick={() => checkInMutation.mutate()}>
                <LogIn className="h-4 w-4" /> Check In
              </Button>
            )}
            {myToday?.checkInAt && !myToday?.checkOutAt && (
              <Button variant="secondary" loading={checkOutMutation.isPending} onClick={() => checkOutMutation.mutate()}>
                <LogOut className="h-4 w-4" /> Check Out
              </Button>
            )}
            <Button variant="secondary" onClick={() => setLeaveModal(true)}>
              <Plus className="h-4 w-4" /> Apply for Leave
            </Button>
          </div>
        }
      />

      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Today's Status"
            value={myToday?.checkInAt ? (myToday.checkOutAt ? 'Completed' : 'Checked In') : 'Not Checked In'}
            subtext={todayStatus ? `Work Date: ${todayStatus.workDate}` : ''}
            icon={<Calendar className="h-5 w-5" />}
            accent={myToday?.checkInAt ? 'green' : 'orange'}
          />
          <StatCard label="Monthly Present Days" value={summary.presentDays} subtext={`${summary.halfDays} half days`} icon={<CheckCircle className="h-5 w-5" />} accent="green" />
          <StatCard label="Hours Worked (Month)" value={`${summary.totalHoursWorked}h`} icon={<LogIn className="h-5 w-5" />} accent="red" />
          <StatCard
            label={canApprove ? 'Team Present Today' : 'Pending Leaves'}
            value={canApprove ? `${todayStatus?.teamPresentCount ?? 0} / ${todayStatus?.totalStaffCount ?? 0}` : leaves.filter((l) => l.status === 'PENDING').length}
            icon={<Calendar className="h-5 w-5" />}
            accent="neutral"
          />
        </div>
      )}

      <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-0.5 dark:border-[#2E3038] dark:bg-[#1D1E22]">
        <button
          onClick={() => setTab('attendance')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${tab === 'attendance' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'}`}
        >
          Attendance Log
        </button>
        <button
          onClick={() => setTab('leaves')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${tab === 'leaves' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'}`}
        >
          Leave Requests ({leaves.length})
        </button>
        <button
          onClick={() => setTab('holidays')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${tab === 'holidays' ? 'bg-[#FEE2E2] text-[#DC2626]' : 'text-[#6B7280]'}`}
        >
          Holiday Calendar ({holidays.length})
        </button>
      </div>

      {isLoading ? (
        <LoadingState label="Loading HR records..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : tab === 'attendance' ? (
        attendanceHistory.length === 0 ? (
          <EmptyState title="No attendance records" description="Check in today to start tracking attendance." />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Check In</th>
                    <th className="px-4 py-3">Check Out</th>
                    <th className="px-4 py-3">Hours</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                  {attendanceHistory.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-medium text-[#252525] dark:text-white">
                        {a.employeeName} <span className="text-xs text-[#6B7280]">({a.employeeCode})</span>
                      </td>
                      <td className="px-4 py-3 text-xs">{formatDate(a.workDate)}</td>
                      <td className="px-4 py-3 text-xs text-[#6B7280]">{formatDateTime(a.checkInAt)}</td>
                      <td className="px-4 py-3 text-xs text-[#6B7280]">{formatDateTime(a.checkOutAt)}</td>
                      <td className="px-4 py-3 text-xs font-semibold">{a.hoursWorked != null ? `${a.hoursWorked}h` : '—'}</td>
                      <td className="px-4 py-3"><StatusBadge value={a.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : tab === 'leaves' ? (
        leaves.length === 0 ? (
          <EmptyState title="No leave requests" description="Submit a leave application using the button above." />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Status</th>
                    {canApprove && <th className="px-4 py-3 text-right">Review</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                  {leaves.map((lr) => (
                    <tr key={lr.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#252525] dark:text-white">{lr.employeeName}</p>
                        <p className="text-xs text-[#6B7280]">Balance: {lr.leaveBalance}d</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">{lr.leaveType}</td>
                      <td className="px-4 py-3 text-xs">
                        {formatDate(lr.startDate)} → {formatDate(lr.endDate)} ({lr.daysCount}d)
                      </td>
                      <td className="px-4 py-3 text-xs text-[#6B7280] max-w-xs truncate">{lr.reason}</td>
                      <td className="px-4 py-3"><StatusBadge value={lr.status} /></td>
                      {canApprove && (
                        <td className="px-4 py-3 text-right">
                          {lr.status === 'PENDING' && (
                            <div className="inline-flex gap-1.5">
                              <Button size="sm" variant="secondary" onClick={() => approveMutation.mutate(lr.id)}>
                                <CheckCircle className="h-3.5 w-3.5 text-emerald-600" /> Approve
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => rejectMutation.mutate(lr.id)}>
                                <XCircle className="h-3.5 w-3.5 text-[#991B1B]" /> Reject
                              </Button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        <Card>
          <CardHeader
            title="Company Holiday Calendar"
            action={
              isAdmin && (
                <Button size="sm" onClick={() => setHolidayModal(true)}>
                  <Plus className="h-4 w-4" /> Add Holiday
                </Button>
              )
            }
          />
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
            {holidays.map((h) => (
              <div key={h.id} className="flex items-center justify-between px-5 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-[#252525] dark:text-white">{h.name}</p>
                  <p className="text-xs text-[#6B7280]">{formatDate(h.holidayDate)} · {h.description || 'Public Holiday'}</p>
                </div>
                {isAdmin && (
                  <Button variant="ghost" size="sm" onClick={() => deleteHolidayMutation.mutate(h.id)}>
                    <Trash2 className="h-4 w-4 text-[#991B1B]" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Apply Leave Modal */}
      <Modal open={leaveModal} onClose={() => setLeaveModal(false)} title="Apply for Leave">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyLeaveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Leave Type *</Label>
            <Select value={leaveForm.leaveType} onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}>
              <option value="ANNUAL">Annual Leave</option>
              <option value="SICK">Sick Leave</option>
              <option value="CASUAL">Casual Leave</option>
              <option value="UNPAID">Unpaid Leave</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Start Date *</Label>
              <Input type="date" required value={leaveForm.startDate} onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })} />
            </div>
            <div>
              <Label>End Date *</Label>
              <Input type="date" required value={leaveForm.endDate} onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Reason *</Label>
            <Textarea required value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setLeaveModal(false)}>Cancel</Button>
            <Button type="submit" loading={applyLeaveMutation.isPending}>Submit Request</Button>
          </div>
        </form>
      </Modal>

      {/* Add Holiday Modal */}
      <Modal open={holidayModal} onClose={() => setHolidayModal(false)} title="Add Holiday">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createHolidayMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Holiday Name *</Label>
            <Input required value={holidayForm.name} onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })} />
          </div>
          <div>
            <Label>Date *</Label>
            <Input type="date" required value={holidayForm.holidayDate} onChange={(e) => setHolidayForm({ ...holidayForm, holidayDate: e.target.value })} />
          </div>
          <div>
            <Label>Description</Label>
            <Input value={holidayForm.description} onChange={(e) => setHolidayForm({ ...holidayForm, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setHolidayModal(false)}>Cancel</Button>
            <Button type="submit" loading={createHolidayMutation.isPending}>Add Holiday</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

