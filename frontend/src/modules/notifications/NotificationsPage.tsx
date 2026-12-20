import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Megaphone, Check } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { notificationService } from '@/services/notificationService';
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
import { formatDateTime, formatLabel, getErrorMessage } from '@/utils/format';

export const NotificationsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const canBroadcast = hasRole('SUPER_ADMIN', 'MANAGER');

  const [announceModal, setAnnounceModal] = useState(false);
  const [announceForm, setAnnounceForm] = useState({
    title: '',
    message: '',
    targetRole: 'ALL',
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationService.list(0, 50),
  });

  const markReadMutation = useMutation({
    mutationFn: notificationService.markRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const markAllMutation = useMutation({
    mutationFn: notificationService.markAllRead,
    onSuccess: () => {
      showToast('All notifications marked as read', 'success');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const broadcastMutation = useMutation({
    mutationFn: () => notificationService.sendAnnouncement(announceForm),
    onSuccess: (res) => {
      showToast(`Announcement sent to ${res.sentCount} users`, 'success');
      setAnnounceModal(false);
      setAnnounceForm({ title: '', message: '', targetRole: 'ALL' });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const items = data?.content || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        subtitle="Stay informed on assignments, approvals, invoices, milestones, and announcements."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" loading={markAllMutation.isPending} onClick={() => markAllMutation.mutate()}>
              <CheckCheck className="h-4 w-4" /> Mark All Read
            </Button>
            {canBroadcast && (
              <Button onClick={() => setAnnounceModal(true)}>
                <Megaphone className="h-4 w-4" /> Send Announcement
              </Button>
            )}
          </div>
        }
      />

      {isLoading ? (
        <LoadingState label="Loading notifications..." />
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="You're all caught up"
          description="Notifications for tasks, projects, leave approvals, and billing will appear here."
        />
      ) : (
        <Card className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
          {items.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-4 px-5 py-4 ${
                !n.read ? 'bg-[#FEE2E2]/30 dark:bg-red-950/20' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    !n.read ? 'bg-[#DC2626] text-white' : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-gray-800'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#252525] dark:text-white">{n.title}</span>
                    <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-semibold text-[#6B7280] dark:bg-gray-800">
                      {formatLabel(n.type)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6B7280] dark:text-gray-300">{n.message}</p>
                  <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#6B7280]">
                    <span>{formatDateTime(n.createdAt)}</span>
                    {n.link && (
                      <Link to={n.link} className="font-semibold text-[#DC2626] hover:underline">
                        Open Item →
                      </Link>
                    )}
                  </div>
                </div>
              </div>
              {!n.read && (
                <Button variant="secondary" size="sm" onClick={() => markReadMutation.mutate(n.id)}>
                  <Check className="h-3.5 w-3.5" /> Read
                </Button>
              )}
            </div>
          ))}
        </Card>
      )}

      <Modal open={announceModal} onClose={() => setAnnounceModal(false)} title="Broadcast Announcement">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            broadcastMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>Title *</Label>
            <Input required value={announceForm.title} onChange={(e) => setAnnounceForm({ ...announceForm, title: e.target.value })} />
          </div>
          <div>
            <Label>Target Audience</Label>
            <Select value={announceForm.targetRole} onChange={(e) => setAnnounceForm({ ...announceForm, targetRole: e.target.value })}>
              <option value="ALL">All Active Users</option>
              <option value="EMPLOYEE">Employees Only</option>
              <option value="MANAGER">Managers Only</option>
              <option value="CLIENT">Clients Only</option>
            </Select>
          </div>
          <div>
            <Label>Message *</Label>
            <Textarea required value={announceForm.message} onChange={(e) => setAnnounceForm({ ...announceForm, message: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAnnounceModal(false)}>Cancel</Button>
            <Button type="submit" loading={broadcastMutation.isPending}>Send Announcement</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

