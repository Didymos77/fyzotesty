/**
 * Format ISO date "YYYY-MM-DD" to Czech "d. M. YYYY" (e.g. "2026-12-01" -> "1. 12. 2026").
 */
export function formatCzechDate(isoDate: string): string {
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  return `${day}. ${month}. ${year}`;
}

/**
 * Calendar month addition equivalent to Excel EDATE(date, months).
 * Clamps end-of-month dates (e.g. 2026-08-31 + 18m -> 2028-02-29, 2025-08-31 + 18m -> 2027-02-28).
 */
export function addMonthsEdate(isoDate: string, months: number): string | null {
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const monthIdx = parseInt(match[2], 10) - 1; // 0..11
  const day = parseInt(match[3], 10);

  const totalMonths = year * 12 + monthIdx + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIdx = ((totalMonths % 12) + 12) % 12;

  // Last day of targetMonthIdx
  const lastDayOfMonth = new Date(Date.UTC(targetYear, targetMonthIdx + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfMonth);

  const y = String(targetYear).padStart(4, '0');
  const m = String(targetMonthIdx + 1).padStart(2, '0');
  const d = String(clampedDay).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Sanitize string for safe cross-platform filename (ASCII-friendly, preserves readability).
 */
export function sanitizeFilename(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
}

export function formatFullName(titleBefore: string, lastName: string, firstName: string): string {
  const left = [titleBefore.trim(), lastName.trim()].filter(Boolean).join(' ');
  return [left, firstName.trim()].filter(Boolean).join(' ');
}

export function formatTitleAndLastName(titleBefore: string, lastName: string): string {
  return [titleBefore.trim(), lastName.trim()].filter(Boolean).join(' ');
}

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
