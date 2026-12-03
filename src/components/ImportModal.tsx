import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { formatRunSeconds } from '../engine/scoring';
import {
  type ImportedRowPreview,
  type ImportParseResult,
  parseClipboardText,
  parseFileBuffer,
} from '../io/importer';
import type { Gender, GroupCode } from '../types/models';
import { formatCzechDate } from '../utils/format';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmImport: (payload: {
    rows: ImportedRowPreview[];
    importPerformances: boolean;
    detectedTestDateIso: string | null;
    applyDetectedTestDate: boolean;
  }) => Promise<void>;
}

export function ImportModal({ open, onClose, onConfirmImport }: ImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [pasteText, setPasteText] = useState('');
  const [defaultGroup, setDefaultGroup] = useState<GroupCode>('2');
  const [importPerformances, setImportPerformances] = useState(true);
  const [applyDetectedTestDate, setApplyDetectedTestDate] = useState(true);
  const [result, setResult] = useState<ImportParseResult | null>(null);
  const [rows, setRows] = useState<ImportedRowPreview[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const resetState = () => {
    setResult(null);
    setRows([]);
    setError(null);
    setPasteText('');
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseFileBuffer(buf, file.name, defaultGroup, true);
      if (parsed.rows.length === 0) {
        setError(
          'V souboru nebyly nalezeny žádné řádky s příjmením nebo jménem. Zkontrolujte hlavičky sloupců (příjmení, jméno, datum narození, skupina).',
        );
        return;
      }
      setResult(parsed);
      setRows(parsed.rows);
      setImportPerformances(parsed.hasAnyPerformances);
    } catch (err) {
      setError(
        `Nepodařilo se načíst soubor: ${err instanceof Error ? err.message : 'neznámá chyba'}`,
      );
    }
  };

  const handleParsePaste = () => {
    setError(null);
    if (!pasteText.trim()) {
      setError('Vložte prosím zkopírovanou tabulku (včetně prvního řádku s názvy sloupců).');
      return;
    }
    const parsed = parseClipboardText(pasteText, defaultGroup, true);
    if (parsed.rows.length === 0) {
      setError(
        'Nepodařilo se rozpoznat žádné osoby. Ujistěte se, že první řádek obsahuje hlavičky (např. příjmení, jméno, datum narození, skupina).',
      );
      return;
    }
    setResult(parsed);
    setRows(parsed.rows);
    setImportPerformances(parsed.hasAnyPerformances);
  };

  const updateRowGender = (idx: number, gender: Gender) => {
    setRows((prev) =>
      prev.map((r, i) =>
        i === idx ? { ...r, gender, genderSource: 'manual', genderUncertain: false } : r,
      ),
    );
  };

  const updateRowGroup = (idx: number, group: GroupCode) => {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, group, groupWasMissing: false } : r)),
    );
  };

  const applyDefaultGroupToMissing = (nextGroup: GroupCode) => {
    setDefaultGroup(nextGroup);
    setRows((prev) => prev.map((r) => (r.groupWasMissing ? { ...r, group: nextGroup } : r)));
  };

  const handleConfirm = async () => {
    if (rows.length === 0) return;
    setBusy(true);
    try {
      await onConfirmImport({
        rows,
        importPerformances,
        detectedTestDateIso: result?.detectedTestDateIso ?? null,
        applyDetectedTestDate,
      });
      handleClose();
    } finally {
      setBusy(false);
    }
  };

  const uncertainCount = rows.filter((r) => r.genderUncertain).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-[#0f294a]" />
            <h2 className="text-lg font-bold text-slate-900">
              Import seznamu účastníků (.xlsx / .csv / schránka)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!result ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMode('file')}
                    className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
                      mode === 'file' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Upload className="h-4 w-4" />
                    Vybrat soubor (.xlsx / .csv)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('paste')}
                    className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
                      mode === 'paste' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <ClipboardPaste className="h-4 w-4" />
                    Vložit ze schránky
                  </button>
                </div>

                <div className="flex items-center gap-2 text-sm">
                  <span className="font-medium text-slate-600">Výchozí skupina (když chybí):</span>
                  <select
                    value={defaultGroup}
                    onChange={(e) => setDefaultGroup(e.target.value as GroupCode)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 font-semibold"
                  >
                    <option value="2">Skupina 2</option>
                    <option value="2C">Podskupina 2C</option>
                    <option value="3">Skupina 3</option>
                    <option value="4">Skupina 4</option>
                  </select>
                </div>
              </div>

              {mode === 'file' ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files[0];
                    if (f) void handleFile(f);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center hover:border-blue-500 hover:bg-blue-50/40 transition"
                >
                  <Upload className="mb-3 h-10 w-10 text-blue-700" />
                  <p className="text-base font-bold text-slate-900">
                    Klepněte pro výběr souboru ze Souborů na iPadu (nebo přetáhněte sem)
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Podporuje Excel (<code>.xlsx</code>) i CSV (<code>.csv</code>, UTF-8 i Windows-1250).
                  </p>
                  <p className="mt-3 text-xs text-slate-500">
                    Rozpozná šablonu pro personální oddělení (<code>hodnost, titul, příjmení, jméno, OEC, datum narození, skupina</code>) i stávající tabulky (<code>prijmeni, jmeno, dat_nar, sk_tp, čl_V…</code>).
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.tsv,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFile(f);
                      e.target.value = '';
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <textarea
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    rows={8}
                    placeholder={'titul\tpříjmení\tjméno\tdatum narození\tskupina\nMgr.\tNovák\tJan\t15.4.1999\t2'}
                    className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleParsePaste}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0f294a] px-5 text-sm font-semibold text-white hover:bg-[#173a66]"
                  >
                    Načíst vloženou tabulku
                  </button>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                <div>
                  <p className="font-bold text-slate-900">
                    Nalezeno {rows.length} osob (zdroj: {result.encodingUsed})
                  </p>
                  <p className="text-xs text-slate-600">
                    Po importu budou všichni označeni jako „Čeká na prezenci“ bez startovního čísla – přítomnost a čísla přiřadíte v kroku 2. Prezence.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetState}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Vybrat jiný soubor
                </button>
              </div>

              {uncertainCount > 0 && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div>
                    <strong>Zkontrolujte rod (M/Ž) u {uncertainCount} osob</strong> – jméno nebo příjmení nebylo jednoznačně v českém slovníku. Klepnutím na tlačítko M/Ž hodnotu ihned upravíte.
                  </div>
                </div>
              )}

              {result.hasLegacyRunFormat && (
                <div className="rounded-xl border border-blue-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <strong>Detekován starý excelový zápis běhu (M.SS):</strong> hodnoty jako <code>3.59</code> nebo <code>4.1</code> byly automaticky převedeny na standardní tvar <code>3:59</code>, <code>4:10</code>.
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-slate-600">Chybějící skupina →</span>
                  <select
                    value={defaultGroup}
                    onChange={(e) => applyDefaultGroupToMissing(e.target.value as GroupCode)}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-semibold"
                  >
                    <option value="2">Sk. 2</option>
                    <option value="2C">Sk. 2C</option>
                    <option value="3">Sk. 3</option>
                    <option value="4">Sk. 4</option>
                  </select>
                </div>

                {result.hasAnyPerformances && (
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={importPerformances}
                      onChange={(e) => setImportPerformances(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700"
                    />
                    Načíst i předvyplněné výkony ze souboru
                  </label>
                )}

                {result.detectedTestDateIso && (
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={applyDetectedTestDate}
                      onChange={(e) => setApplyDetectedTestDate(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700"
                    />
                    Nastavit datum testu termínu na {formatCzechDate(result.detectedTestDateIso)}
                  </label>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 text-left">#</th>
                      <th className="px-3 py-2.5 text-left">Titul, příjmení, jméno</th>
                      <th className="px-3 py-2.5 text-left">Datum narození</th>
                      <th className="px-3 py-2.5 text-center">Skupina</th>
                      <th className="px-3 py-2.5 text-center">Rod (M/Ž)</th>
                      {result.hasAnyPerformances && importPerformances && (
                        <th className="px-3 py-2.5 text-left">Výkony v souboru</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {rows.map((row, idx) => (
                      <tr
                        key={`${row.rowNumber}-${idx}`}
                        className={row.genderUncertain ? 'bg-amber-50/70' : undefined}
                      >
                        <td className="px-3 py-2 text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {[row.rank, row.titleBefore, row.lastName, row.firstName]
                            .filter(Boolean)
                            .join(' ')}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-slate-700">
                          {row.birthDateRaw || (
                            <span className="text-xs font-semibold text-amber-700">chybí</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <select
                            value={row.group}
                            onChange={(e) => updateRowGroup(idx, e.target.value as GroupCode)}
                            className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                          >
                            <option value="2">2</option>
                            <option value="2C">2C</option>
                            <option value="3">3</option>
                            <option value="4">4</option>
                          </select>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateRowGender(idx, row.gender === 'M' ? 'F' : 'M')}
                              className={`h-8 min-w-[44px] rounded-lg px-2 text-xs font-bold transition ${
                                row.gender === 'F'
                                  ? 'bg-pink-100 text-pink-900 border border-pink-300'
                                  : 'bg-blue-100 text-blue-900 border border-blue-300'
                              }`}
                            >
                              {row.gender === 'F' ? 'Ž' : 'M'}
                            </button>
                            {row.genderUncertain && (
                              <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                Zkontrolovat
                              </span>
                            )}
                          </div>
                        </td>
                        {result.hasAnyPerformances && importPerformances && (
                          <td className="px-3 py-2 text-xs text-slate-600 tabular-nums">
                            {[
                              row.performances.test_1 &&
                                `Čl: ${(row.performances.test_1.tenthsSec / 10).toFixed(1).replace('.', ',')}`,
                              row.performances.test_3 && `Kl: ${row.performances.test_3.reps}`,
                              row.performances.test_4 && `CMT: ${row.performances.test_4.reps}`,
                              row.performances.test_5 &&
                                `Běh: ${formatRunSeconds(row.performances.test_5.totalSec)}${
                                  row.legacyRunRaw ? ` (z ${row.legacyRunRaw})` : ''
                                }`,
                            ]
                              .filter(Boolean)
                              .join(' • ') || '—'}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
          <span className="text-xs text-slate-500">
            Dopočtené sloupce (body, celkem, klasifikace, platnost) se automaticky ignorují.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Zrušit
            </button>
            {result && (
              <button
                type="button"
                disabled={busy || rows.length === 0}
                onClick={handleConfirm}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0f294a] px-5 text-sm font-semibold text-white hover:bg-[#173a66] disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                Naimportovat {rows.length} osob
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
