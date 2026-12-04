import type { HelpSectionId } from '../help/helpContent';
import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderOpen,
  HelpCircle,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import { PwaUpdateButton } from '../components/PwaUpdateButton';
import type { PwaState } from '../hooks/usePwa';
import { deliverFile } from '../io/exporter';
import {
  generateEmptyHrTemplateCsv,
  generateEmptyHrTemplateXlsx,
  generateSampleHrTemplateCsv,
  generateSampleHrTemplateXlsx,
} from '../io/templates';
import type { AppSettings, TestSession } from '../types/models';
import { formatCzechDate, getTodayIso } from '../utils/format';

export interface SessionSummaryRow {
  session: TestSession;
  participantCount: number;
  completedCount: number;
}

interface HomeViewProps {
  sessions: SessionSummaryRow[];
  settings: AppSettings;
  pwa: PwaState;
  onCreateSession: (data: {
    title: string;
    testDate: string;
    chairperson: string;
    allowException2CDefault: boolean;
  }) => Promise<void>;
  onOpenSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onRestoreBackupFile: (file: File) => Promise<void>;
  onOpenSettings: () => void;
  onOpenHelp: (section?: HelpSectionId) => void;
  onToast: (text: string, tone?: 'success' | 'info' | 'warning') => void;
}

export function HomeView({
  sessions,
  settings,
  pwa,
  onCreateSession,
  onOpenSession,
  onDeleteSession,
  onRestoreBackupFile,
  onOpenSettings,
  onOpenHelp,
  onToast,
}: HomeViewProps) {
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [title, setTitle] = useState('');
  const [testDate, setTestDate] = useState(getTodayIso());
  const [chairperson, setChairperson] = useState(settings.chairperson);
  const [allow2C, setAllow2C] = useState(settings.allowException2CDefault);
  const [creating, setCreating] = useState(false);

  const handleOpenNewForm = () => {
    const today = getTodayIso();
    setTestDate(today);
    setTitle(`Prověrky uchazečů ${formatCzechDate(today)}`);
    setChairperson(settings.chairperson);
    setAllow2C(settings.allowException2CDefault);
    setShowNewForm(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await onCreateSession({
        title: title.trim() || `Prověrky uchazečů ${formatCzechDate(testDate)}`,
        testDate,
        chairperson: chairperson.trim() || settings.chairperson,
        allowException2CDefault: allow2C,
      });
      setShowNewForm(false);
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadTemplate = async (kind: 'empty-xlsx' | 'empty-csv' | 'sample-xlsx' | 'sample-csv') => {
    if (kind === 'empty-xlsx') {
      await deliverFile(
        generateEmptyHrTemplateXlsx(),
        'fyzotesty_sablona_personalni_prazdna.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        true,
      );
      onToast('Prázdná Excel šablona pro personální připravena.');
    } else if (kind === 'empty-csv') {
      await deliverFile(
        generateEmptyHrTemplateCsv(),
        'fyzotesty_sablona_personalni_prazdna.csv',
        'text/csv;charset=utf-8',
        true,
      );
      onToast('Prázdná CSV šablona pro personální připravena.');
    } else if (kind === 'sample-xlsx') {
      await deliverFile(
        generateSampleHrTemplateXlsx(),
        'fyzotesty_vzor_personalni_vyplnena.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        true,
      );
      onToast('Vzorová vyplněná Excel tabulka připravena.');
    } else {
      await deliverFile(
        generateSampleHrTemplateCsv(),
        'fyzotesty_vzor_personalni_vyplnena.csv',
        'text/csv;charset=utf-8',
        true,
      );
      onToast('Vzorová vyplněná CSV tabulka připravena.');
    }
  };

  return (
    <div className="min-h-full bg-slate-100">
      {/* Navy top header */}
      <header className="bg-[#0f294a] text-white shadow-md safe-top">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 border border-white/15">
              <ShieldCheck className="h-6 w-6 text-amber-300" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight">Fyzotesty PČR</h1>
              <p className="text-xs text-blue-200">
                Plně offline hodnocení fyzické způsobilosti (ZPPP č. 100/2012 • PPP č. 112/2025)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                pwa.offlineReady
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                  : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
              }`}
            >
              {pwa.isOnline ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <WifiOff className="h-4 w-4" />
              )}
              {pwa.isOnline
                ? pwa.offlineReady
                  ? 'Připraveno 100 % offline'
                  : 'Ukládám do offline paměti…'
                : 'Běží v režimu offline'}
            </span>

            <PwaUpdateButton pwa={pwa} />

            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-sm font-semibold hover:bg-white/20"
            >
              <Settings className="h-4 w-4" />
              Nastavení útvaru
            </button>

            <button
              type="button"
              onClick={() => onOpenHelp()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-sm font-semibold hover:bg-white/20"
            >
              <HelpCircle className="h-4 w-4" />
              Nápověda
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        {/* Standalone / ITP guidance banner */}
        {!pwa.isStandalone && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <strong>Tip pro iPad:</strong> Přidejte aplikaci na plochu (<em>Sdílet → Přidat na plochu</em>). Spouštění z ikony na ploše chrání lokální data před 7denním promazáním Safari a zajistí 100% offline provoz.
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenHelp('install')}
              className="h-9 shrink-0 rounded-lg bg-amber-900 px-3 text-xs font-bold text-white hover:bg-amber-800"
            >
              Jak nainstalovat
            </button>
          </div>
        )}

        {/* Primary actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Termíny prověrek</h2>
            <p className="text-sm text-slate-600">
              Všechna data jsou uložena výhradně lokálně v tomto zařízení (IndexedDB).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50 active:scale-95 transition"
            >
              <Upload className="h-4 w-4" />
              Obnovit zálohu (.json)
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onRestoreBackupFile(f);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={handleOpenNewForm}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#0f294a] px-5 text-sm font-bold text-white shadow-md hover:bg-[#173a66] active:scale-95 transition"
            >
              <Plus className="h-5 w-5" />
              Nový termín
            </button>
          </div>
        </div>

        {/* Inline New Session Creator */}
        {showNewForm && (
          <form
            onSubmit={handleCreate}
            className="rounded-2xl border-2 border-blue-200 bg-white p-5 shadow-md space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Vytvořit nový termín prověrek</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Název termínu
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Datum testu
                </label>
                <input
                  type="date"
                  required
                  value={testDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setTestDate(nextDate);
                    if (title.startsWith('Prověrky uchazečů ')) {
                      setTitle(`Prověrky uchazečů ${formatCzechDate(nextDate)}`);
                    }
                  }}
                  className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Vedoucí komise (předvyplněno ze šablony)
                </label>
                <input
                  type="text"
                  value={chairperson}
                  onChange={(e) => setChairperson(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <label className="mt-4 sm:mt-5 flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={allow2C}
                  onChange={(e) => setAllow2C(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-blue-700"
                />
                Povolit výjimku 2C (≥ 25 b. bez minima na test) pro uchazeče sk. 2
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Zrušit
              </button>
              <button
                type="submit"
                disabled={creating}
                className="h-11 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Vytvořit a otevřít termín
              </button>
            </div>
          </form>
        )}

        {/* Sessions List */}
        {sessions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <Calendar className="mx-auto mb-3 h-12 w-12 text-slate-300" />
            <h3 className="text-lg font-bold text-slate-900">Zatím nemáte žádný termín</h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
              Vytvořte nový termín, naimportujte tabulku od personálního oddělení a mějte vše připravené offline před začátkem zkoušek.
            </p>
            <button
              type="button"
              onClick={handleOpenNewForm}
              className="mt-5 inline-flex h-12 items-center gap-2 rounded-xl bg-[#0f294a] px-6 text-sm font-bold text-white hover:bg-[#173a66]"
            >
              <Plus className="h-5 w-5" />
              Vytvořit první termín
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sessions.map(({ session, participantCount, completedCount }) => {
              const needsBackup =
                participantCount > 0 &&
                (!session.lastBackupAt || session.updatedAt > session.lastBackupAt);
              return (
                <div
                  key={session.id}
                  onClick={() => onOpenSession(session.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenSession(session.id);
                    }
                  }}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-blue-400 hover:shadow-md transition cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 group-hover:text-[#0f294a]">
                        {session.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatCzechDate(session.testDate)} • {session.location} • {session.chairperson}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          window.confirm(
                            `Opravdu smazat termín „${session.title}“ včetně všech ${participantCount} osob?`,
                          )
                        ) {
                          void onDeleteSession(session.id);
                        }
                      }}
                      title="Smazat termín"
                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-800">
                        Účastníků: {participantCount}
                      </span>
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-800">
                        Vyhodnoceno: {completedCount}/{participantCount}
                      </span>
                      {session.allowException2CDefault && (
                        <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-blue-800">
                          2C povoleno
                        </span>
                      )}
                      {needsBackup && (
                        <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-amber-900">
                          Nezálohované změny
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                      <FolderOpen className="h-4 w-4" />
                      Otevřít
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* HR Templates Download Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-bold text-slate-900">
                Šablony tabulky pro personální oddělení (ke stažení a odeslání)
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Pošlete prázdnou tabulku personálnímu oddělení – postupně doplní uchazeče a den před testy vám ji pošlou zpět k offline importu. Sloupce: <code>hodnost, titul, příjmení, jméno, OEC, datum narození, skupina</code> (u uchazečů stačí titul, příjmení, jméno, datum narození, skupina).
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => void handleDownloadTemplate('empty-xlsx')}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-50 border border-blue-200 px-3 text-xs font-bold text-blue-900 hover:bg-blue-100 active:scale-95 transition"
                >
                  <Download className="h-4 w-4" />
                  Prázdná šablona (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadTemplate('empty-csv')}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-50 border border-slate-300 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 active:scale-95 transition"
                >
                  <Download className="h-4 w-4" />
                  Prázdná šablona (.csv)
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadTemplate('sample-xlsx')}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 text-xs font-bold text-emerald-900 hover:bg-emerald-100 active:scale-95 transition"
                >
                  <Download className="h-4 w-4" />
                  Vzor vyplněný (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadTemplate('sample-csv')}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-50 border border-slate-300 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 active:scale-95 transition"
                >
                  <Download className="h-4 w-4" />
                  Vzor vyplněný (.csv)
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
