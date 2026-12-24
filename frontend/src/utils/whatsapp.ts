export interface ParsedPhoneResult {
  valid: boolean;
  waDigits: string;
  formatted: string;
  reason?: string;
}

/**
 * Normalizes and validates Indian mobile numbers for WhatsApp Click-to-Chat (91XXXXXXXXXX).
 */
export function parseIndianWhatsAppPhone(raw?: string | null): ParsedPhoneResult {
  if (!raw || !raw.trim() || /not\s*available/i.test(raw)) {
    return { valid: false, waDigits: '', formatted: raw || 'Missing', reason: 'Missing phone number' };
  }

  // Handle multi-number strings like "090923 29528 / +91 91762 77101"
  const primarySegment = raw.split(/[\/,;]/)[0].trim();
  let digits = primarySegment.replace(/\D/g, '');

  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    const waDigits = `91${digits}`;
    return {
      valid: true,
      waDigits,
      formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
    };
  }

  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    const local = digits.slice(2);
    return {
      valid: true,
      waDigits: digits,
      formatted: `+91 ${local.slice(0, 5)} ${local.slice(5)}`,
    };
  }

  return {
    valid: false,
    waDigits: '',
    formatted: primarySegment,
    reason: 'Invalid Indian mobile number',
  };
}

export function buildWhatsAppUrl(waDigits: string, message: string): string {
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppWebUrl(waDigits: string, message: string): string {
  return `https://web.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(message)}`;
}

export interface WhatsAppHistoryEntry {
  id: string;
  clientId: string;
  clientName: string;
  phone: string;
  date: string;
  status: 'Sent' | 'Skipped';
  message: string;
}

const HISTORY_STORAGE_KEY = 'kygon_whatsapp_history';

export function loadWhatsAppHistory(): WhatsAppHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function appendWhatsAppHistory(entry: WhatsAppHistoryEntry): WhatsAppHistoryEntry[] {
  const existing = loadWhatsAppHistory();
  const next = [entry, ...existing].slice(0, 500);
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearWhatsAppHistory(): void {
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
}
