import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Archive,
  Download,
  Edit3,
  Eye,
  FileJson,
  FileSpreadsheet,
  FileText,
  Mail,
  Printer,
  Share2,
} from 'lucide-react';
import { db, getCertificateTemplate, sortParticipantsForField } from '../db/database';
import { CERTIFICATE_TEMPLATE_ID } from '../types/models';
import { evaluateParticipant } from '../engine/scoring';
import {
  assignPdfToWindow,
  certificateFileName,
  deliverFile,
  deliverFiles,
  exportSessionJsonBackup,
  generateBasicExportPdfs,
  generateCompleteSessionZip,
  generateIndividualCertificatesZip,
  generateSummaryCsv,
  generateSummaryXlsx,
  openBlankPreviewTab,
} from '../io/exporter';
import { EmailExportDialog } from '../components/EmailExportDialog';
import { PdfPreviewModal } from '../components/PdfPreviewModal';
import { emailSettingsFromSettings, combineRecipients } from '../io/email';
import {
  buildEmailAttachments,
  type EmailExportKind,
} from '../io/export-attachments';
import { generateCertificatesPdf, generateSingleCertificatePdf } from '../io/pdf-certificate';
import { generateSummaryPdf } from '../io/pdf-summary';
import type { AppSettings, Gender, Participant, TestSession } from '../types/models';
import { formatTitleAndLastName, sanitizeFilename } from '../utils/format';

interface ResultsExportViewProps {
  session: TestSession;
  participants: Participant[];
  settings: AppSettings;
  onUpdateSession: (patch: Partial<TestSession>) => Promise<void>;
  onTogglePrintTotalInHeader: (enabled: boolean) => Promise<void>;
  onQuickToggleGender: (p: Participant, nextGender: Gender) => Promise<void>;
  onQuickToggle2C: (p: Participant, nextAllow2C: boolean) => Promise<void>;
  onEditParticipant: (p: Participant) => void;
  onToast: (text: string, tone?: 'success' | 'info' | 'warning') => void;
  onOpenSettings: () => void;
}

type BulkScope = 'evaluated' | 'passed' | 'selected';

export function ResultsExportView({
  session,
  participants,
  settings,
  onUpdateSession,
  onTogglePrintTotalInHeader,
  onQuickToggleGender,
  onQuickToggle2C,
  onEditParticipant,
  onToast,
  onOpenSettings,
}: ResultsExportViewProps) {
  const templateAsset = useLiveQuery(() => db.assets.get(CERTIFICATE_TEMPLATE_ID), []);
  const [bulkScope, setBulkScope] = useState<BulkScope>('evaluated');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{
    bytes: Uint8Array;
    title: string;
    fileName: string;
  } | null>(null);
  const [emailDialog, setEmailDialog] = useState<{
    kind: EmailExportKind;
    single?: { participant: Participant; index: number };
  } | null>(null);
  const emailRecipients = useMemo(() => {
    const cfg = emailSettingsFromSettings(settings);
    return combineRecipients(cfg.defaultRecipient, cfg.additionalRecipients);
  }, [settings]);

  const ordered = useMemo(
    () => sortParticipantsForField(participants.filter((p) => p.attendance !== 'absent')),
    [participants],
  );

  const evaluatedRows = useMemo(
    () => ordered.map((p) => ({ participant: p, ev: evaluateParticipant(p, session) })),
    [ordered, session],
  );

  const stats = useMemo(() => {
    let passed = 0;
    let passed2C = 0;
    let failed = 0;
    let incomplete = 0;
    for (const r of evaluatedRows) {
      if (r.ev.status === 'passed') {
        passed++;
        if (r.ev.passedVia2C) passed2C++;
      } else if (r.ev.status === 'failed') {
        failed++;
      } else {
        incomplete++;
      }
    }
    return { total: evaluatedRows.length, passed, passed2C, failed, incomplete };
  }, [evaluatedRows]);

  const targetParticipantsForBulk = useMemo(() => {
    if (bulkScope === 'passed') {
      return evaluatedRows.filter((r) => r.ev.status === 'passed').map((r) => r.participant);
    }
    if (bulkScope === 'selected') {
      return evaluatedRows
        .filter((r) => selectedIds.has(r.participant.id))
        .map((r) => r.participant);
    }
    // Default: all evaluated (passed + failed)
    const complete = evaluatedRows
      .filter((r) => r.ev.status !== 'incomplete')
      .map((r) => r.participant);
    return complete.length > 0 ? complete : ordered;
  }, [bulkScope, evaluatedRows, selectedIds, ordered]);

  const datePrefix = sanitizeFilename(session.testDate || 'termin');

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusyLabel(label);
    try {
      await fn();
    } catch (err) {
      onToast(
        `Chyba při exportu: ${err instanceof Error ? err.message : 'neznámá chyba'}`,
        'warning',
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const confirmWithoutTemplate = async (): Promise<boolean> => {
    if (await getCertificateTemplate()) return true;
    return window.confirm(
      'Šablona osvědčení (podpis a razítko) není nahrána. Osvědčení se vytisknou bez podkladu.\n\nPokračovat bez šablony? (Šablonu nahrajete v Nastavení.)',
    );
  };

  const closePdfPreview = () => {
    setPdfPreview(null);
  };

  const showPdfPreview = (
    bytes: Uint8Array,
    title: string,
    fileName: string,
    blankTab: Window | null,
  ) => {
    if (assignPdfToWindow(blankTab, bytes)) {
      onToast(`${title} otevřen v novém okně.`);
      return;
    }
    // iPad PWA / blocked popup: in-app overlay with pdf.js canvas (iframe+blob is blank on iOS).
    try {
      blankTab?.close();
    } catch {
      // ignore
    }
    setPdfPreview({ bytes, title, fileName });
    onToast(`${title} otevřen v aplikaci.`);
  };

  const handleBulkPdf = (previewOnly: boolean) => {
    if (targetParticipantsForBulk.length === 0) {
      onToast('Pro zvolený rozsah nejsou žádní účastníci.', 'warning');
      return;
    }
    // Open blank tab during the click gesture (before await) — required for desktop Safari.
    const blankTab = previewOnly ? openBlankPreviewTab() : null;
    void runAction('Generuji hromadné PDF osvědčení…', async () => {
      if (!(await confirmWithoutTemplate())) {
        try {
          blankTab?.close();
        } catch {
          // ignore
        }
        return;
      }
      const bytes = await generateCertificatesPdf(targetParticipantsForBulk, session, {
        printTotalInHeader: settings.printTotalInHeader,
        template: await getCertificateTemplate(),
      });
      if (previewOnly) {
        showPdfPreview(
          bytes,
          `Náhled osvědčení (${targetParticipantsForBulk.length} stran)`,
          `${datePrefix}_osvedceni_hromadne.pdf`,
          blankTab,
        );
      } else {
        await deliverFile(
          bytes,
          `${datePrefix}_osvedceni_hromadne.pdf`,
          'application/pdf',
          true,
        );
        onToast(
          `Hromadné PDF osvědčení (${targetParticipantsForBulk.length} stran) připraveno.`,
        );
      }
    });
  };

  const handleSinglePdf = (p: Participant, idx: number, previewOnly: boolean) => {
    const blankTab = previewOnly ? openBlankPreviewTab() : null;
    void runAction(`Generuji osvědčení pro ${p.lastName}…`, async () => {
      if (!(await confirmWithoutTemplate())) {
        try {
          blankTab?.close();
        } catch {
          // ignore
        }
        return;
      }
      const bytes = await generateSingleCertificatePdf(p, session, {
        printTotalInHeader: settings.printTotalInHeader,
        template: await getCertificateTemplate(),
      });
      const fileName = certificateFileName(p, idx);
      if (previewOnly) {
        showPdfPreview(bytes, `Náhled: ${p.lastName} ${p.firstName}`, fileName, blankTab);
      } else {
        await deliverFile(bytes, fileName, 'application/pdf', true);
        onToast(`Osvědčení PDF pro ${p.lastName} ${p.firstName} připraveno.`);
      }
    });
  };

  const handleZipIndividualPdfs = () => {
    if (targetParticipantsForBulk.length === 0) {
      onToast('Pro zvolený rozsah nejsou žádní účastníci.', 'warning');
      return;
    }
    void runAction('Balím jednotlivá PDF osvědčení do ZIP…', async () => {
      if (!(await confirmWithoutTemplate())) return;
      const bytes = await generateIndividualCertificatesZip(
        targetParticipantsForBulk,
        session,
        settings.printTotalInHeader,
        undefined,
        await getCertificateTemplate(),
      );
      await deliverFile(
        bytes,
        `${datePrefix}_osvedceni_jednotlive.zip`,
        'application/zip',
        true,
      );
      onToast(`ZIP s ${targetParticipantsForBulk.length} jednotlivými PDF připraven.`);
    });
  };

  const handleSummaryXlsx = () => {
    void runAction('Generuji souhrnnou tabulku Excel…', async () => {
      const bytes = generateSummaryXlsx(ordered, session);
      await deliverFile(
        bytes,
        `${datePrefix}_vysledky.xlsx`,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        true,
      );
      onToast('Souhrnná tabulka Excel (.xlsx) připravena.');
    });
  };

  const handleSummaryCsv = () => {
    void runAction('Generuji souhrnnou tabulku CSV…', async () => {
      const bytes = generateSummaryCsv(ordered, session);
      await deliverFile(bytes, `${datePrefix}_vysledky.csv`, 'text/csv;charset=utf-8', true);
      onToast('Souhrnná tabulka CSV (UTF-8 BOM) připravena.');
    });
  };

  const handleSummaryPdf = (previewOnly: boolean) => {
    const blankTab = previewOnly ? openBlankPreviewTab() : null;
    void runAction('Generuji souhrnné PDF A4 na šířku…', async () => {
      const bytes = await generateSummaryPdf(ordered, session);
      if (previewOnly) {
        showPdfPreview(
          bytes,
          'Náhled Tiskové A4 PDF (souhrnná tabulka)',
          `${datePrefix}_vysledky.pdf`,
          blankTab,
        );
      } else {
        await deliverFile(bytes, `${datePrefix}_vysledky.pdf`, 'application/pdf', true);
        onToast('Souhrnná výsledková listina PDF připravena.');
      }
    });
  };

  const handleBasicExport = () => {
    if (ordered.length === 0) {
      onToast('Nejsou žádní účastníci k exportu.', 'warning');
      return;
    }
    if (targetParticipantsForBulk.length === 0) {
      onToast('Pro zvolený rozsah osvědčení nejsou žádní účastníci.', 'warning');
      return;
    }
    void runAction('Připravuji Export základ (2× PDF)…', async () => {
      if (!(await confirmWithoutTemplate())) return;
      const basic = await generateBasicExportPdfs(
        ordered,
        targetParticipantsForBulk,
        session,
        settings.printTotalInHeader,
        undefined,
        await getCertificateTemplate(),
      );
      await deliverFiles(
        [
          {
            bytes: basic.summaryPdf,
            fileName: basic.summaryFileName,
            mimeType: 'application/pdf',
          },
          {
            bytes: basic.certificatesPdf,
            fileName: basic.certificatesFileName,
            mimeType: 'application/pdf',
          },
        ],
        true,
      );
      onToast(
        `Export základ připraven: souhrnná tabulka PDF + hromadné osvědčení (${targetParticipantsForBulk.length} stran).`,
      );
    });
  };

  const handleCompleteZip = () => {
    void runAction('Sestavuji kompletní balíček termínu (ZIP)…', async () => {
      if (!(await confirmWithoutTemplate())) return;
      const bytes = await generateCompleteSessionZip(
        ordered,
        session,
        settings.printTotalInHeader,
        undefined,
        await getCertificateTemplate(),
      );
      await onUpdateSession({ lastBackupAt: new Date().toISOString() });
      await deliverFile(
        bytes,
        `${datePrefix}_fyzotesty_komplet.zip`,
        'application/zip',
        true,
      );
      onToast('Kompletní balíček termínu (.zip) včetně JSON zálohy připraven.');
    });
  };

  const handleJsonBackup = () => {
    void runAction('Ukládám JSON zálohu…', async () => {
      const { bytes, fileName } = await exportSessionJsonBackup(session.id);
      await deliverFile(bytes, fileName, 'application/json', true);
      onToast('JSON záloha termínu připravena k uložení.');
    });
  };

  const buildAttachmentsForEmail = async (kind: EmailExportKind) => {
    const needsTemplate =
      kind === 'certificate_single' ||
      kind === 'certs_bulk_pdf' ||
      kind === 'certs_zip' ||
      kind === 'complete_zip';
    if (needsTemplate && !(await confirmWithoutTemplate())) return [];
    if ((kind === 'certs_bulk_pdf' || kind === 'certs_zip') && targetParticipantsForBulk.length === 0) {
      throw new Error('Pro zvolený rozsah nejsou žádní účastníci.');
    }
    return buildEmailAttachments(kind, {
      session,
      ordered,
      certificateTargets: targetParticipantsForBulk,
      single: emailDialog?.single,
      printTotalInHeader: settings.printTotalInHeader,
      template: needsTemplate ? await getCertificateTemplate() : null,
    });
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === ordered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(ordered.map((p) => p.id)));
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6">
      {/* KPI Stats Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-slate-500">Účastníků celkem</div>
          <div className="mt-1 text-3xl font-black text-slate-900 tabular-nums">{stats.total}</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-emerald-800">Splnilo</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-900 tabular-nums">
              {stats.passed}
            </span>
            {stats.passed2C > 0 && (
              <span className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-900">
                z toho {stats.passed2C} na 2C
              </span>
            )}
          </div>
        </div>
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-red-800">Nesplnilo</div>
          <div className="mt-1 text-3xl font-black text-red-900 tabular-nums">{stats.failed}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-slate-500">Rozpracováno</div>
          <div className="mt-1 text-3xl font-black text-slate-700 tabular-nums">
            {stats.incomplete}
          </div>
        </div>
      </div>

      {/* Print & Export Control Panel */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        {/* Editable Chairperson + 2C + Faint total */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 items-end border-b border-slate-100 pb-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
              Vedoucí komise na osvědčení
            </label>
            <input
              type="text"
              value={session.chairperson}
              onChange={(e) => void onUpdateSession({ chairperson: e.target.value })}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-blue-600 focus:outline-none"
            />
          </div>

          <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={session.allowException2CDefault}
              onChange={(e) =>
                void onUpdateSession({ allowException2CDefault: e.target.checked })
              }
              className="h-5 w-5 rounded border-slate-300 text-blue-700"
            />
            Povolit výjimku 2C pro termín (≥ 25 b.)
          </label>

          <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={settings.printTotalInHeader}
              onChange={(e) => void onTogglePrintTotalInHeader(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-blue-700"
            />
            Slabý součet bodů vpravo nahoře na PDF
          </label>
        </div>

        {templateAsset === undefined && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>Šablona osvědčení není nahrána.</strong> PDF osvědčení se vytvoří bez
                podkladu (bez podpisu a razítka). Nahrajte šablonu jednou v Nastavení – uloží se do
                zařízení a funguje offline.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="h-10 rounded-xl bg-amber-900 px-4 text-xs font-bold text-white hover:bg-amber-800"
            >
              Otevřít nastavení
            </button>
          </div>
        )}

        {/* Certificate Exports */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase text-slate-500">Rozsah osvědčení:</span>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: 'evaluated', label: 'Všichni vyhodnocení' },
                    { id: 'passed', label: `Pouze Splnil(a) (${stats.passed})` },
                    { id: 'selected', label: `Ruční výběr (${selectedIds.size})` },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setBulkScope(s.id)}
                    className={`h-8 rounded-lg px-3 text-xs font-bold transition ${
                      bulkScope === s.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {busyLabel && (
              <span className="text-xs font-bold text-blue-700 animate-pulse">{busyLabel}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!!busyLabel || ordered.length === 0}
              onClick={() => handleBulkPdf(false)}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0f294a] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#173a66] disabled:opacity-40 active:scale-95 transition"
            >
              <Printer className="h-4 w-4" />
              Hromadná osvědčení PDF ({targetParticipantsForBulk.length})
            </button>

            <button
              type="button"
              disabled={!!busyLabel || ordered.length === 0}
              onClick={() => handleBulkPdf(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
            >
              <Eye className="h-4 w-4" />
              Náhled osvědčení
            </button>

            <button
              type="button"
              disabled={!!busyLabel || ordered.length === 0}
              onClick={handleZipIndividualPdfs}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              ZIP jednotlivých PDF
            </button>
          </div>
        </div>

        {/* Summary Table & Backup Exports */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase text-slate-500">Souhrnná tabulka:</span>
            <button
              type="button"
              disabled={!!busyLabel || ordered.length === 0}
              onClick={handleSummaryXlsx}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-40"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              disabled={!!busyLabel || ordered.length === 0}
              onClick={handleSummaryCsv}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              CSV (.csv)
            </button>
            <button
              type="button"
              disabled={!!busyLabel || ordered.length === 0}
              onClick={() => handleSummaryPdf(false)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
            >
              <FileText className="h-4 w-4" />
              Tiskové PDF (A4)
            </button>
            <button
              type="button"
              disabled={!!busyLabel || ordered.length === 0}
              onClick={() => handleSummaryPdf(true)}
              title="Náhled souhrnné tabulky (Tiskové A4 PDF) – bez uložení"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
            >
              <Eye className="h-4 w-4" />
              Náhled Tiskové A4 PDF
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!!busyLabel || ordered.length === 0}
              onClick={handleCompleteZip}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-40 active:scale-95 transition"
            >
              <Archive className="h-4 w-4" />
              Exportovat vše (ZIP)
            </button>
            <button
              type="button"
              disabled={!!busyLabel || ordered.length === 0}
              onClick={handleBasicExport}
              title="Souhrnná tabulka PDF + jedno hromadné PDF osvědčení (bez ZIP)"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-600 bg-white px-4 text-xs font-bold text-emerald-900 hover:bg-emerald-50 disabled:opacity-40 active:scale-95 transition"
            >
              <FileText className="h-4 w-4" />
              Export základ
            </button>
            <button
              type="button"
              disabled={!!busyLabel}
              onClick={handleJsonBackup}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <FileJson className="h-4 w-4" />
              Záloha JSON
            </button>
          </div>
        </div>

        {/* E-mail export (vždy s výslovným potvrzením uživatele) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="text-xs text-slate-600">
            <span className="font-bold uppercase text-slate-500">Příjemci e-mailu: </span>
            {emailRecipients.length > 0 ? (
              <strong className="break-all text-slate-900">{emailRecipients.join(', ')}</strong>
            ) : (
              <span className="font-semibold text-amber-800">
                nenastaveno –{' '}
                <button type="button" onClick={onOpenSettings} className="underline">
                  zadat v Nastavení
                </button>
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={!!busyLabel || ordered.length === 0}
            onClick={() => setEmailDialog({ kind: 'certs_bulk_pdf' })}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-4 text-xs font-bold text-blue-900 hover:bg-blue-100 disabled:opacity-40"
          >
            <Mail className="h-4 w-4" />
            Odeslat e-mailem…
          </button>
        </div>
      </section>

      <EmailExportDialog
        open={emailDialog !== null}
        onClose={() => setEmailDialog(null)}
        settings={settings}
        session={session}
        initialKind={emailDialog?.kind ?? 'certs_bulk_pdf'}
        singleLabel={
          emailDialog?.single
            ? `${emailDialog.single.participant.lastName} ${emailDialog.single.participant.firstName}`.trim()
            : undefined
        }
        availableKinds={[
          'certificate_single',
          'certs_bulk_pdf',
          'certs_zip',
          'summary_xlsx',
          'summary_csv',
          'summary_pdf',
          'complete_zip',
        ]}
        certificateCount={targetParticipantsForBulk.length}
        buildAttachments={buildAttachmentsForEmail}
        onOpenSettings={onOpenSettings}
        onToast={onToast}
      />

      {pdfPreview && (
        <PdfPreviewModal
          bytes={pdfPreview.bytes}
          title={pdfPreview.title}
          fileName={pdfPreview.fileName}
          onClose={closePdfPreview}
          onToast={onToast}
        />
      )}

      {/* Full Results Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
            <tr>
              <th className="px-2.5 py-3 text-center">
                <input
                  type="checkbox"
                  checked={ordered.length > 0 && selectedIds.size === ordered.length}
                  onChange={toggleSelectAll}
                  aria-label="Vybrat všechny"
                  className="h-4 w-4 rounded border-slate-300"
                />
              </th>
              <th className="px-2.5 py-3 text-center">St. č.</th>
              <th className="px-2.5 py-3 text-left">Účastník</th>
              <th className="px-2.5 py-3 text-center">Sk.</th>
              <th className="px-2.5 py-3 text-center">M/Ž</th>
              <th className="px-2.5 py-3 text-right">čl. běh</th>
              <th className="px-2.5 py-3 text-right">Kliky</th>
              <th className="px-2.5 py-3 text-right">CMT</th>
              <th className="px-2.5 py-3 text-right">Běh 1 km</th>
              <th className="px-2.5 py-3 text-right">Celkem</th>
              <th className="px-2.5 py-3 text-center">Hodnocení</th>
              <th className="px-2.5 py-3 text-center">Platnost do</th>
              <th className="px-2.5 py-3 text-right">Osvědčení</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {evaluatedRows.map(({ participant: p, ev }, idx) => {
              const d1 = ev.disciplines.test_1;
              const d3 = ev.disciplines.test_3;
              const d4 = ev.disciplines.test_4;
              const d5 = ev.disciplines.test_5;

              const renderCell = (d: typeof d1) => {
                if (!d.required) {
                  return <span className="text-slate-400">nekoná</span>;
                }
                if (!d.recorded) {
                  return <span className="text-slate-300">—</span>;
                }
                return (
                  <div className="tabular-nums">
                    <span className="text-slate-700">{d.formattedPerformance}</span>{' '}
                    <span
                      className={`font-black ${
                        d.meetsMinPerTest
                          ? 'text-slate-900'
                          : 'rounded bg-red-100 px-1 py-0.5 text-red-800'
                      }`}
                    >
                      ({d.points} b.)
                    </span>
                  </div>
                );
              };

              return (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-2.5 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(p.id)}
                      onChange={() => toggleSelectId(p.id)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                  </td>
                  <td className="px-2.5 py-2.5 text-center font-black text-slate-700 tabular-nums">
                    {p.startNumber !== null ? `#${p.startNumber}` : p.order}
                  </td>
                  <td className="px-2.5 py-2.5">
                    <div className="font-bold text-slate-900">
                      {formatTitleAndLastName(p.titleBefore, p.lastName)} {p.firstName}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">{p.birthDateRaw}</div>
                  </td>
                  <td className="px-2.5 py-2.5 text-center">
                    <div className="flex flex-col items-center gap-0.5">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-xs font-black ${
                          ev.passedVia2C
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {ev.certificateGroup}
                      </span>
                      {p.group === '2' && (
                        <button
                          type="button"
                          onClick={() => void onQuickToggle2C(p, !ev.effectiveAllow2C)}
                          title="Přepnout výjimku 2C pro tuto osobu"
                          className={`text-[10px] font-bold underline ${
                            ev.effectiveAllow2C ? 'text-blue-700' : 'text-slate-400'
                          }`}
                        >
                          {ev.effectiveAllow2C ? '2C zap.' : '2C vyp.'}
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => void onQuickToggleGender(p, p.gender === 'M' ? 'F' : 'M')}
                      className={`h-8 min-w-[34px] rounded-lg px-2 text-xs font-bold ${
                        p.gender === 'F'
                          ? 'bg-pink-100 text-pink-900'
                          : 'bg-blue-100 text-blue-900'
                      }`}
                    >
                      {p.gender === 'F' ? 'Ž' : 'M'}
                    </button>
                  </td>
                  <td className="px-2.5 py-2.5 text-right">{renderCell(d1)}</td>
                  <td className="px-2.5 py-2.5 text-right">{renderCell(d3)}</td>
                  <td className="px-2.5 py-2.5 text-right">{renderCell(d4)}</td>
                  <td className="px-2.5 py-2.5 text-right">{renderCell(d5)}</td>
                  <td className="px-2.5 py-2.5 text-right text-base font-black text-slate-900 tabular-nums">
                    {ev.totalPoints}
                  </td>
                  <td className="px-2.5 py-2.5 text-center">
                    <span
                      title={ev.reason}
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-black ${
                        ev.status === 'passed'
                          ? ev.passedVia2C
                            ? 'bg-blue-100 text-blue-900'
                            : 'bg-emerald-100 text-emerald-900'
                          : ev.status === 'failed'
                            ? 'bg-red-100 text-red-900'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ev.verdictLabel}
                    </span>
                    {ev.status === 'failed' && ev.reason && (
                      <div className="mt-0.5 max-w-[160px] truncate text-[10px] text-red-700" title={ev.reason}>
                        {ev.reason}
                      </div>
                    )}
                  </td>
                  <td className="px-2.5 py-2.5 text-center tabular-nums text-slate-700">
                    {ev.validityDateFormatted || <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-2.5 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!!busyLabel}
                        onClick={() => handleSinglePdf(p, idx, true)}
                        title="Náhled PDF osvědčení"
                        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!!busyLabel}
                        onClick={() => handleSinglePdf(p, idx, false)}
                        title="Uložit / Sdílet PDF osvědčení"
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0f294a] px-2.5 text-xs font-bold text-white hover:bg-[#173a66]"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        PDF
                      </button>
                      <button
                        type="button"
                        disabled={!!busyLabel}
                        onClick={() =>
                          setEmailDialog({ kind: 'certificate_single', single: { participant: p, index: idx } })
                        }
                        title="Odeslat osvědčení e-mailem"
                        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                      >
                        <Mail className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditParticipant(p)}
                        title="Upravit údaje"
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
