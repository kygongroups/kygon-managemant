import React, { useEffect, useMemo, useState } from 'react';
import {
  MessageCircle,
  ExternalLink,
  CheckCircle2,
  SkipForward,
  ArrowRight,
  AlertTriangle,
  Eye,
  History,
  Trash2,
  ImagePlus,
  Copy,
  X,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { Button, Label, Modal, Textarea } from '@/components/ui';
import { formatDateTime } from '@/utils/format';
import {
  appendWhatsAppHistory,
  buildWhatsAppUrl,
  buildWhatsAppWebUrl,
  clearWhatsAppHistory,
  loadWhatsAppHistory,
  parseIndianWhatsAppPhone,
  type WhatsAppHistoryEntry,
} from '@/utils/whatsapp';

export interface BulkWhatsAppClient {
  id: string;
  clientName: string;
  contactNumber: string;
  workRequired?: string;
}

type QueueItemStatus = 'PENDING' | 'OPENED' | 'SENT' | 'SKIPPED';

interface QueueItem {
  client: BulkWhatsAppClient;
  waDigits: string;
  formattedPhone: string;
  status: QueueItemStatus;
  alreadySentToday: boolean;
}

interface InvalidItem {
  client: BulkWhatsAppClient;
  rawPhone: string;
  reason: string;
}

interface BulkWhatsAppModalProps {
  open: boolean;
  onClose: () => void;
  selectedClients: BulkWhatsAppClient[];
  onSentRecorded?: () => void;
}

async function copyImageFileToClipboard(file: File): Promise<boolean> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    return false;
  }
  try {
    let pngBlob: Blob;
    if (file.type === 'image/png') {
      pngBlob = file;
    } else {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(bitmap, 0, 0);
      pngBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
      });
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return true;
  } catch {
    return false;
  }
}

export const BulkWhatsAppModal: React.FC<BulkWhatsAppModalProps> = ({
  open,
  onClose,
  selectedClients,
  onSentRecorded,
}) => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'compose' | 'history'>('compose');
  const [message, setMessage] = useState(
    'Hello {name}, greetings from Kygon Groups! We noticed your business and would love to help you build a modern website/software solution. Can we schedule a quick call?'
  );
  const [showPreview, setShowPreview] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [invalidItems, setInvalidItems] = useState<InvalidItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [history, setHistory] = useState<WhatsAppHistoryEntry[]>(() => loadWhatsAppHistory());

  useEffect(() => {
    if (!open) return;
    const currentHistory = loadWhatsAppHistory();
    setHistory(currentHistory);
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const sentTodayIds = new Set(
      currentHistory
        .filter((h) => h.status === 'Sent' && h.date.startsWith(todayPrefix))
        .map((h) => h.clientId)
    );

    const validList: QueueItem[] = [];
    const invalidList: InvalidItem[] = [];
    const seenDigits = new Set<string>();

    for (const c of selectedClients) {
      const parsed = parseIndianWhatsAppPhone(c.contactNumber);
      if (!parsed.valid) {
        invalidList.push({
          client: c,
          rawPhone: c.contactNumber || '—',
          reason: parsed.reason || 'Invalid phone number',
        });
        continue;
      }
      if (seenDigits.has(parsed.waDigits)) {
        invalidList.push({
          client: c,
          rawPhone: parsed.formatted,
          reason: 'Duplicate mobile number in selection',
        });
        continue;
      }
      seenDigits.add(parsed.waDigits);
      validList.push({
        client: c,
        waDigits: parsed.waDigits,
        formattedPhone: parsed.formatted,
        status: 'PENDING',
        alreadySentToday: sentTodayIds.has(c.id),
      });
    }

    setQueue(validList);
    setInvalidItems(invalidList);
    setActiveIndex(0);
    setTab('compose');
  }, [open, selectedClients]);

  const activeItem = queue[activeIndex] ?? null;

  const renderedMessage = useMemo(() => {
    if (!activeItem) return message;
    return message.replace(/\{name\}/gi, activeItem.client.clientName);
  }, [message, activeItem]);

  const openedCount = queue.filter((q) => q.status === 'OPENED').length;
  const sentCount = queue.filter((q) => q.status === 'SENT').length;
  const pendingCount = queue.filter((q) => q.status === 'PENDING' || q.status === 'OPENED').length;

  const moveToNextPending = (updatedQueue: QueueItem[], fromIndex: number) => {
    const nextAfter = updatedQueue.findIndex(
      (q, idx) => idx > fromIndex && (q.status === 'PENDING' || q.status === 'OPENED')
    );
    if (nextAfter !== -1) {
      setActiveIndex(nextAfter);
      return;
    }
    const firstPending = updatedQueue.findIndex(
      (q) => q.status === 'PENDING' || q.status === 'OPENED'
    );
    if (firstPending !== -1) {
      setActiveIndex(firstPending);
    }
  };

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  const handleImageSelect = async (file: File | null) => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    if (!file) {
      setImageFile(null);
      setImagePreviewUrl(null);
      return;
    }
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    const copied = await copyImageFileToClipboard(file);
    if (copied) {
      showToast('Image ready! Press Ctrl + V inside WhatsApp chat to paste & send.', 'success');
    }
  };

  const markActiveOpened = async () => {
    if (!activeItem || !message.trim() || activeItem.status === 'SENT') return;
    if (imageFile) {
      const copied = await copyImageFileToClipboard(imageFile);
      if (copied) {
        showToast('Image copied — press Ctrl + V in WhatsApp chat to attach it.', 'success');
      }
    }
    setQueue((prev) =>
      prev.map((q, idx) =>
        idx === activeIndex && q.status === 'PENDING' ? { ...q, status: 'OPENED' } : q
      )
    );
  };

  const activeWaUrl = activeItem ? buildWhatsAppUrl(activeItem.waDigits, renderedMessage) : '#';
  const activeWaWebUrl = activeItem ? buildWhatsAppWebUrl(activeItem.waDigits, renderedMessage) : '#';

  const handleMarkAsSent = () => {
    if (!activeItem || activeItem.status === 'SENT') return;
    const entry: WhatsAppHistoryEntry = {
      id: `${Date.now()}-${activeItem.client.id}`,
      clientId: activeItem.client.id,
      clientName: activeItem.client.clientName,
      phone: activeItem.formattedPhone,
      date: new Date().toISOString(),
      status: 'Sent',
      message: renderedMessage,
    };
    const updatedHistory = appendWhatsAppHistory(entry);
    setHistory(updatedHistory);

    const updatedQueue = queue.map((q, idx) =>
      idx === activeIndex ? { ...q, status: 'SENT' as QueueItemStatus, alreadySentToday: true } : q
    );
    setQueue(updatedQueue);
    moveToNextPending(updatedQueue, activeIndex);
    onSentRecorded?.();
  };

  const handleSkip = () => {
    if (!activeItem || activeItem.status === 'SENT') return;
    const entry: WhatsAppHistoryEntry = {
      id: `${Date.now()}-${activeItem.client.id}`,
      clientId: activeItem.client.id,
      clientName: activeItem.client.clientName,
      phone: activeItem.formattedPhone,
      date: new Date().toISOString(),
      status: 'Skipped',
      message: renderedMessage,
    };
    setHistory(appendWhatsAppHistory(entry));

    const updatedQueue = queue.map((q, idx) =>
      idx === activeIndex ? { ...q, status: 'SKIPPED' as QueueItemStatus } : q
    );
    setQueue(updatedQueue);
    moveToNextPending(updatedQueue, activeIndex);
  };

  const handleNextClient = () => {
    if (queue.length === 0) return;
    setActiveIndex((prev) => (prev + 1) % queue.length);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bulk WhatsApp Messaging"
      subtitle="Free Click-to-Chat workflow — open each chat, press Send in WhatsApp, then confirm."
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-0.5 dark:border-[#2E3038] dark:bg-[#16171B]">
          <button
            type="button"
            onClick={() => setTab('compose')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'compose'
                ? 'bg-white text-[#DC2626] shadow-sm dark:bg-[#1D1E22]'
                : 'text-[#6B7280]'
            }`}
          >
            <MessageCircle className="h-3.5 w-3.5" /> Composer ({selectedClients.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'history'
                ? 'bg-white text-[#DC2626] shadow-sm dark:bg-[#1D1E22]'
                : 'text-[#6B7280]'
            }`}
          >
            <History className="h-3.5 w-3.5" /> Sending History ({history.length})
          </button>
        </div>

        {tab === 'compose' ? (
          <>
            {/* Sending Progress Strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 text-center dark:border-[#2E3038] dark:bg-[#16171B]">
                <p className="text-[11px] text-[#6B7280]">Total Selected</p>
                <p className="text-base font-bold text-[#252525] dark:text-white">{selectedClients.length}</p>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 text-center dark:border-[#2E3038] dark:bg-[#16171B]">
                <p className="text-[11px] text-[#6B7280]">Opened</p>
                <p className="text-base font-bold text-blue-600">{openedCount}</p>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 text-center dark:border-[#2E3038] dark:bg-[#16171B]">
                <p className="text-[11px] text-[#6B7280]">Pending</p>
                <p className="text-base font-bold text-amber-600">{pendingCount}</p>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 text-center dark:border-[#2E3038] dark:bg-[#16171B]">
                <p className="text-[11px] text-[#6B7280]">Invalid Numbers</p>
                <p className="text-base font-bold text-[#DC2626]">{invalidItems.length}</p>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Completed</p>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-300">{sentCount}</p>
              </div>
            </div>

            {/* Message Composer */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="mb-0">
                  Message ({queue.length} valid recipient{queue.length === 1 ? '' : 's'})
                </Label>
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] hover:underline"
                >
                  <Eye className="h-3.5 w-3.5" /> {showPreview ? 'Hide Preview' : 'Preview Message'}
                </button>
              </div>
              <Textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your WhatsApp message... Use {name} to insert the client's name."
              />
              <p className="text-[11px] text-[#6B7280]">
                Tip: Use <code className="rounded bg-[#F3F4F6] px-1 dark:bg-gray-800">{'{name}'}</code> to automatically personalize with each client&apos;s name.
              </p>

              {/* Optional Image Attachment (Clipboard Auto-Copy for WhatsApp Web/App) */}
              <div className="rounded-lg border border-dashed border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#2E3038] dark:bg-[#16171B]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <ImagePlus className="h-4 w-4 text-[#DC2626]" />
                    <span className="font-semibold text-[#252525] dark:text-white">
                      Attach Image (Optional)
                    </span>
                    <span className="text-[#6B7280]">
                      — auto-copied when opening WhatsApp; press <kbd className="rounded border px-1 py-0.5 text-[10px]">Ctrl+V</kbd> in chat
                    </span>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-semibold text-[#252525] hover:border-[#DC2626] dark:border-[#343742] dark:bg-[#1D1E22] dark:text-white">
                    <ImagePlus className="h-3.5 w-3.5 text-[#DC2626]" />
                    {imageFile ? 'Change Image' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageSelect(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                {imageFile && imagePreviewUrl && (
                  <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-white p-2 dark:border-[#2E3038] dark:bg-[#1D1E22]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={imagePreviewUrl}
                        alt="WhatsApp attachment preview"
                        className="h-12 w-12 rounded-md object-cover border border-[#E5E7EB]"
                      />
                      <div className="min-w-0 text-xs">
                        <p className="truncate font-semibold text-[#252525] dark:text-white">
                          {imageFile.name}
                        </p>
                        <p className="text-[11px] text-emerald-600">
                          Ready — paste with Ctrl+V in WhatsApp
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          const ok = await copyImageFileToClipboard(imageFile);
                          showToast(
                            ok ? 'Image copied! Paste with Ctrl+V in WhatsApp.' : 'Unable to copy image on this browser.',
                            ok ? 'success' : 'warning'
                          );
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        title="Remove image"
                        onClick={() => handleImageSelect(null)}
                      >
                        <X className="h-4 w-4 text-[#DC2626]" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {showPreview && activeItem && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs dark:border-emerald-900 dark:bg-emerald-950/20">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                    Preview for {activeItem.client.clientName} ({activeItem.formattedPhone}):
                  </p>
                  <p className="mt-1 whitespace-pre-line text-[#252525] dark:text-gray-200">
                    {renderedMessage || '—'}
                  </p>
                </div>
              )}
            </div>

            {/* Active Client Control Card */}
            {activeItem ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-3 dark:border-[#2E3038] dark:bg-[#1D1E22]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      Recipient {activeIndex + 1} of {queue.length}
                    </p>
                    <h4 className="text-sm font-bold text-[#252525] dark:text-white">
                      {activeItem.client.clientName}
                    </h4>
                    <p className="text-xs text-[#6B7280] tabular-nums">
                      {activeItem.formattedPhone}
                      {activeItem.client.workRequired ? ` · ${activeItem.client.workRequired}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeItem.alreadySentToday && activeItem.status !== 'SENT' && (
                      <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                        Already sent today
                      </span>
                    )}
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                        activeItem.status === 'SENT'
                          ? 'bg-emerald-100 text-emerald-700'
                          : activeItem.status === 'OPENED'
                            ? 'bg-blue-100 text-blue-700'
                            : activeItem.status === 'SKIPPED'
                              ? 'bg-gray-100 text-gray-600'
                              : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {activeItem.status === 'SENT'
                        ? 'Sent'
                        : activeItem.status === 'OPENED'
                          ? 'Opened (Press Send in WhatsApp)'
                          : activeItem.status === 'SKIPPED'
                            ? 'Skipped'
                            : 'Pending'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {activeItem.status === 'SENT' || !message.trim() ? (
                    <Button type="button" disabled className="bg-emerald-600 text-white">
                      <ExternalLink className="h-4 w-4" />
                      Open WhatsApp
                    </Button>
                  ) : (
                    <>
                      <a
                        href={activeWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={markActiveOpened}
                        className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-700"
                      >
                        <ExternalLink className="h-4 w-4" />
                        {activeItem.status === 'OPENED' ? 'Re-open WhatsApp' : 'Open WhatsApp'}
                      </a>
                      <a
                        href={activeWaWebUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={markActiveOpened}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        WhatsApp Web
                      </a>
                    </>
                  )}

                  <Button
                    type="button"
                    variant="primary"
                    onClick={handleMarkAsSent}
                    disabled={activeItem.status === 'SENT'}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Mark as Sent
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleSkip}
                    disabled={activeItem.status === 'SENT'}
                  >
                    <SkipForward className="h-4 w-4" /> Skip
                  </Button>

                  {queue.length > 1 && (
                    <Button type="button" variant="ghost" onClick={handleNextClient} className="ml-auto">
                      Next Client <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#E5E7EB] p-5 text-center text-xs text-[#6B7280]">
                No valid Indian mobile numbers found in the selected clients.
              </div>
            )}

            {/* Queue List */}
            {queue.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#6B7280]">Selected Recipients</p>
                <div className="max-h-36 overflow-y-auto divide-y divide-[#E5E7EB] rounded-lg border border-[#E5E7EB] dark:divide-[#2E3038] dark:border-[#2E3038]">
                  {queue.map((q, idx) => (
                    <button
                      key={q.client.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                        idx === activeIndex
                          ? 'bg-[#FEE2E2]/50 dark:bg-red-950/30'
                          : 'hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]'
                      }`}
                    >
                      <span className="font-medium text-[#252525] dark:text-white truncate">
                        {idx + 1}. {q.client.clientName}{' '}
                        <span className="text-[#6B7280] font-normal">({q.formattedPhone})</span>
                      </span>
                      <span
                        className={`ml-2 shrink-0 text-[11px] font-semibold ${
                          q.status === 'SENT'
                            ? 'text-emerald-600'
                            : q.status === 'OPENED'
                              ? 'text-blue-600'
                              : q.status === 'SKIPPED'
                                ? 'text-[#6B7280]'
                                : 'text-amber-600'
                        }`}
                      >
                        {q.status}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Invalid Numbers Section */}
            {invalidItems.length > 0 && (
              <div className="rounded-lg border border-red-200 bg-red-50/60 p-3 text-xs dark:border-red-900 dark:bg-red-950/20">
                <p className="flex items-center gap-1.5 font-semibold text-[#991B1B] dark:text-red-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Skipped Invalid / Missing Numbers ({invalidItems.length})
                </p>
                <ul className="mt-1.5 space-y-1 text-[#6B7280] dark:text-gray-300">
                  {invalidItems.map((inv) => (
                    <li key={inv.client.id} className="flex justify-between gap-2">
                      <span className="font-medium text-[#252525] dark:text-white">
                        {inv.client.clientName}
                      </span>
                      <span>
                        {inv.rawPhone} — {inv.reason}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          /* Sending History Tab */
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#6B7280]">
                Confirmed WhatsApp sends & skipped entries stored locally on this device.
              </p>
              {history.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    clearWhatsAppHistory();
                    setHistory([]);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" /> Clear History
                </Button>
              )}
            </div>

            {history.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#6B7280]">
                No WhatsApp sending history recorded yet.
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto rounded-lg border border-[#E5E7EB] dark:border-[#2E3038]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] uppercase text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                    <tr>
                      <th className="px-3 py-2">Client</th>
                      <th className="px-3 py-2">Phone</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="px-3 py-2 font-medium text-[#252525] dark:text-white">
                          {h.clientName}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-[#6B7280]">{h.phone}</td>
                        <td className="px-3 py-2 text-[#6B7280]">{formatDateTime(h.date)}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded px-2 py-0.5 font-semibold ${
                              h.status === 'Sent'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {h.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
