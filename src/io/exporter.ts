import { strToU8, zipSync } from 'fflate';
import * as XLSX from 'xlsx';
import { buildSessionBackup, getEmailSettingsBackup, updateSession } from '../db/database';
import { evaluateParticipant } from '../engine/scoring';
import type { CertificateTemplateAsset, Participant, TestSession } from '../types/models';
import { formatCzechDate, sanitizeFilename } from '../utils/format';
import { templateToBackup } from './certificate-template';
import { generateCertificatesPdf, generateSingleCertificatePdf } from './pdf-certificate';
import type { PdfFontBundle } from './pdf-fonts';
import { generateSummaryPdf } from './pdf-summary';

export const SUMMARY_HEADERS = [
  'St. č.',
  'Poř.',
  'Hodnost',
  'Titul',
  'Příjmení',
  'Jméno',
  'OEC',
  'Datum narození',
  'Rod',
  'Skupina (zadána)',
  'Skupina (osvědčení)',
  'Výjimka 2C',
  'čl. běh [s]',
  'čl. běh [b]',
  'Kliky [poč.]',
  'Kliky [b]',
  'CMT [poč.]',
  'CMT [b]',
  'Běh 1000 m [min:s]',
  'Běh 1000 m [b]',
  'Celkem bodů',
  'Hodnocení',
  'Datum testu',
  'Platnost do',
  'Poznámka',
];

function buildSummaryRows(participants: Participant[], session: TestSession): (string | number)[][] {
  const testDateStr = formatCzechDate(session.testDate);
  return participants.map((p) => {
    const ev = evaluateParticipant(p, session);
    const d1 = ev.disciplines.test_1;
    const d3 = ev.disciplines.test_3;
    const d4 = ev.disciplines.test_4;
    const d5 = ev.disciplines.test_5;

    return [
      p.startNumber ?? '',
      p.order,
      p.rank,
      p.titleBefore,
      p.lastName,
      p.firstName,
      p.serviceId,
      p.birthDateRaw,
      p.gender === 'F' ? 'Ž' : 'M',
      p.group,
      ev.certificateGroup,
      ev.passedVia2C ? 'Ano (2C)' : '',
      d1.recorded ? d1.formattedPerformance : '',
      d1.points ?? '',
      d3.required ? (d3.recorded ? d3.formattedPerformance : '') : 'nekoná',
      d3.required ? (d3.points ?? '') : '',
      d4.recorded ? d4.formattedPerformance : '',
      d4.points ?? '',
      d5.recorded ? d5.formattedPerformance : '',
      d5.points ?? '',
      ev.totalPoints,
      ev.verdictLabel,
      testDateStr,
      ev.validityDateFormatted, // EMPTY for Nesplnil/Nesplnila
      p.note,
    ];
  });
}

export function generateSummaryXlsx(participants: Participant[], session: TestSession): Uint8Array {
  const wb = XLSX.utils.book_new();
  const rows = [SUMMARY_HEADERS, ...buildSummaryRows(participants, session)];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 7 },  // St. č.
    { wch: 6 },  // Poř.
    { wch: 10 }, // Hodnost
    { wch: 8 },  // Titul
    { wch: 18 }, // Příjmení
    { wch: 15 }, // Jméno
    { wch: 12 }, // OEC
    { wch: 14 }, // Datum narození
    { wch: 5 },  // Rod
    { wch: 14 }, // Skupina zadána
    { wch: 16 }, // Skupina osvědčení
    { wch: 11 }, // Výjimka 2C
    { wch: 11 }, // čl. běh s
    { wch: 10 }, // čl. běh b
    { wch: 12 }, // Kliky
    { wch: 9 },  // Kliky b
    { wch: 11 }, // CMT
    { wch: 9 },  // CMT b
    { wch: 17 }, // Běh
    { wch: 12 }, // Běh b
    { wch: 12 }, // Celkem
    { wch: 13 }, // Hodnocení
    { wch: 13 }, // Datum testu
    { wch: 13 }, // Platnost do
    { wch: 24 }, // Poznámka
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Výsledky');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(out);
}

function escapeCsv(val: string | number): string {
  const s = String(val ?? '');
  if (s.includes(';') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateSummaryCsv(participants: Participant[], session: TestSession): Uint8Array {
  const rows = [SUMMARY_HEADERS, ...buildSummaryRows(participants, session)];
  const csv = rows.map((r) => r.map(escapeCsv).join(';')).join('\r\n') + '\r\n';
  return new TextEncoder().encode('\uFEFF' + csv);
}

export function certificateFileName(participant: Participant, indexFallback: number): string {
  const num = String(participant.startNumber ?? participant.order ?? indexFallback + 1).padStart(2, '0');
  const last = sanitizeFilename(participant.lastName || 'ucastnik');
  const first = sanitizeFilename(participant.firstName || '');
  return `${num}_${last}_${first}_osvedceni.pdf`.replace(/_+/g, '_');
}

export async function generateIndividualCertificatesZip(
  participants: Participant[],
  session: TestSession,
  printTotalInHeader: boolean,
  fonts?: PdfFontBundle,
  template?: CertificateTemplateAsset | null,
): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  for (let i = 0; i < participants.length; i++) {
    const p = participants[i];
    const pdfBytes = await generateSingleCertificatePdf(p, session, {
      printTotalInHeader,
      fonts,
      template,
    });
    files[certificateFileName(p, i)] = pdfBytes;
  }
  return zipSync(files, { level: 6 });
}

/**
 * Základní export: souhrnná tabulka PDF + jedno hromadné PDF osvědčení (ne ZIP).
 */
export async function generateBasicExportPdfs(
  summaryParticipants: Participant[],
  certificateParticipants: Participant[],
  session: TestSession,
  printTotalInHeader: boolean,
  fonts?: PdfFontBundle,
  template?: CertificateTemplateAsset | null,
): Promise<{
  summaryPdf: Uint8Array;
  certificatesPdf: Uint8Array;
  summaryFileName: string;
  certificatesFileName: string;
}> {
  const datePrefix = sanitizeFilename(session.testDate || 'termin');
  const [summaryPdf, certificatesPdf] = await Promise.all([
    generateSummaryPdf(summaryParticipants, session, fonts),
    generateCertificatesPdf(certificateParticipants, session, {
      printTotalInHeader,
      fonts,
      template,
    }),
  ]);
  return {
    summaryPdf,
    certificatesPdf,
    summaryFileName: `${datePrefix}_vysledky.pdf`,
    certificatesFileName: `${datePrefix}_osvedceni_hromadne.pdf`,
  };
}

export async function generateCompleteSessionZip(
  participants: Participant[],
  session: TestSession,
  printTotalInHeader: boolean,
  fonts?: PdfFontBundle,
  template?: CertificateTemplateAsset | null,
): Promise<Uint8Array> {
  const datePrefix = sanitizeFilename(session.testDate || 'termin');
  const files: Record<string, Uint8Array> = {};

  // 1) Multi-page bulk PDF of all evaluated certificates
  if (participants.length > 0) {
    files[`${datePrefix}_osvedceni_hromadne.pdf`] = await generateCertificatesPdf(
      participants,
      session,
      { printTotalInHeader, fonts, template },
    );
  }

  // 2) Individual PDFs folder
  for (let i = 0; i < participants.length; i++) {
    const p = participants[i];
    files[`osvedceni_jednotlive/${certificateFileName(p, i)}`] = await generateSingleCertificatePdf(
      p,
      session,
      { printTotalInHeader, fonts, template },
    );
  }

  // 3) Summary tables (.xlsx, .csv, .pdf)
  files[`${datePrefix}_vysledky.xlsx`] = generateSummaryXlsx(participants, session);
  files[`${datePrefix}_vysledky.csv`] = generateSummaryCsv(participants, session);
  files[`${datePrefix}_vysledky.pdf`] = await generateSummaryPdf(participants, session, fonts);

  // 4) Raw JSON backup
  const emailSettings = await getEmailSettingsBackup().catch(() => undefined);
  const backupJson = JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      session,
      participants,
      ...(template ? { certificateTemplate: templateToBackup(template) } : {}),
      ...(emailSettings ? { emailSettings } : {}),
    },
    null,
    2,
  );
  files['zaloha-terminu.json'] = strToU8(backupJson);

  return zipSync(files, { level: 6 });
}

export async function exportSessionJsonBackup(sessionId: string): Promise<{ bytes: Uint8Array; fileName: string }> {
  const payload = await buildSessionBackup(sessionId);
  await updateSession(sessionId, { lastBackupAt: payload.exportedAt });
  const datePrefix = sanitizeFilename(payload.session.testDate || 'termin');
  const bytes = new TextEncoder().encode(JSON.stringify(payload, null, 2));
  return {
    bytes,
    fileName: `${datePrefix}_zaloha_fyzotesty.json`,
  };
}

/**
 * Triggers file download or native iPadOS Share Sheet when requested and supported.
 */
export async function deliverFile(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
  preferShareSheet = false,
): Promise<'shared' | 'downloaded'> {
  const blob = new Blob([bytes as unknown as BlobPart], { type: mimeType });

  if (preferShareSheet && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: mimeType });
      const navWithCanShare = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (!navWithCanShare.canShare || navWithCanShare.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: fileName,
        });
        return 'shared';
      }
    } catch (err) {
      // User cancelled share sheet or unsupported -> fallback to download unless AbortError
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

/** Share/download several files (e.g. Export základ = 2 PDF). Prefers one share sheet when possible. */
export async function deliverFiles(
  files: { bytes: Uint8Array; fileName: string; mimeType: string }[],
  preferShareSheet = false,
): Promise<'shared' | 'downloaded'> {
  if (files.length === 0) return 'downloaded';
  if (files.length === 1) {
    return deliverFile(files[0].bytes, files[0].fileName, files[0].mimeType, preferShareSheet);
  }

  if (preferShareSheet && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const fileObjs = files.map(
        (f) =>
          new File([new Blob([f.bytes as unknown as BlobPart], { type: f.mimeType })], f.fileName, {
            type: f.mimeType,
          }),
      );
      const navWithCanShare = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (!navWithCanShare.canShare || navWithCanShare.canShare({ files: fileObjs })) {
        await navigator.share({
          files: fileObjs,
          title: files.map((f) => f.fileName).join(', '),
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  for (const f of files) {
    await deliverFile(f.bytes, f.fileName, f.mimeType, false);
  }
  return 'downloaded';
}

export function createPdfObjectUrl(bytes: Uint8Array): string {
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

/** True in installed PWA / home-screen mode where new tabs usually do not exist. */
export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone) return true;
  return window.matchMedia?.('(display-mode: standalone)')?.matches === true;
}

/**
 * Open a blank tab synchronously during the user gesture.
 * Returns null when blocked (common on iPad PWA / after async work).
 */
export function openBlankPreviewTab(): Window | null {
  if (typeof window === 'undefined' || isStandaloneDisplay()) return null;
  try {
    const win = window.open('about:blank', '_blank');
    return win && !win.closed ? win : null;
  } catch {
    return null;
  }
}

/** Navigate a previously opened blank tab to the PDF blob. */
export function assignPdfToWindow(win: Window | null, bytes: Uint8Array): boolean {
  if (!win || win.closed) return false;
  try {
    const url = createPdfObjectUrl(bytes);
    win.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
    return true;
  } catch {
    try {
      win.close();
    } catch {
      // ignore
    }
    return false;
  }
}

/**
 * Legacy helper: try a new tab. Prefer openBlankPreviewTab() before async work,
 * then assignPdfToWindow(), with an in-app overlay fallback on iPad/PWA.
 */
export function openPdfPreviewInTab(bytes: Uint8Array): boolean {
  const url = createPdfObjectUrl(bytes);
  try {
    const win = isStandaloneDisplay() ? null : window.open(url, '_blank', 'noopener');
    if (win && !win.closed) {
      setTimeout(() => URL.revokeObjectURL(url), 120_000);
      return true;
    }
  } catch {
    // fall through
  }
  URL.revokeObjectURL(url);
  return false;
}
