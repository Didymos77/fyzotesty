import {
  AlertTriangle,
  ArrowRight,
  Download,
  Edit3,
  FileSpreadsheet,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { deliverFile } from '../io/exporter';
import {
  generateEmptyHrTemplateCsv,
  generateEmptyHrTemplateXlsx,
  generateSampleHrTemplateCsv,
  generateSampleHrTemplateXlsx,
} from '../io/templates';
import type { Gender, GroupCode, Participant, TestSession } from '../types/models';
import { formatTitleAndLastName } from '../utils/format';

interface RosterImportViewProps {
  session: TestSession;
  participants: Participant[];
  onUpdateSession: (patch: Partial<TestSession>) => Promise<void>;
  onOpenImport: () => void;
  onAddManual: () => void;
  onEditParticipant: (p: Participant) => void;
  onDeleteParticipant: (p: Participant) => Promise<void>;
  onQuickToggleGender: (p: Participant, nextGender: Gender) => Promise<void>;
  onQuickChangeGroup: (p: Participant, nextGroup: GroupCode) => Promise<void>;
  onGoToAttendance: () => void;
  onToast: (text: string, tone?: 'success' | 'info' | 'warning') => void;
}

export function RosterImportView({
  session,
  participants,
  onUpdateSession,
  onOpenImport,
  onAddManual,
  onEditParticipant,
  onDeleteParticipant,
  onQuickToggleGender,
  onQuickChangeGroup,
  onGoToAttendance,
  onToast,
}: RosterImportViewProps) {
  const uncertainGenderCount = participants.filter((p) => p.genderUncertain).length;

  const downloadTemplate = async (kind: 'empty-xlsx' | 'empty-csv' | 'sample-xlsx' | 'sample-csv') => {
    if (kind === 'empty-xlsx') {
      await deliverFile(
        generateEmptyHrTemplateXlsx(),
        'fyzotesty_sablona_personalni_prazdna.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        true,
      );
      onToast('Prázdná Excel šablona stažena.');
    } else if (kind === 'empty-csv') {
      await deliverFile(
        generateEmptyHrTemplateCsv(),
        'fyzotesty_sablona_personalni_prazdna.csv',
        'text/csv;charset=utf-8',
        true,
      );
      onToast('Prázdná CSV šablona stažena.');
    } else if (kind === 'sample-xlsx') {
      await deliverFile(
        generateSampleHrTemplateXlsx(),
        'fyzotesty_vzor_personalni_vyplnena.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        true,
      );
      onToast('Vzorová Excel tabulka stažena.');
    } else {
      await deliverFile(
        generateSampleHrTemplateCsv(),
        'fyzotesty_vzor_personalni_vyplnena.csv',
        'text/csv;charset=utf-8',
        true,
      );
      onToast('Vzorová CSV tabulka stažena.');
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6">
      {/* Editable session metadata card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
              Název termínu
            </label>
            <input
              type="text"
              value={session.title}
              onChange={(e) => void onUpdateSession({ title: e.target.value })}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-medium focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
              Datum testu
            </label>
            <input
              type="date"
              value={session.testDate}
              onChange={(e) => void onUpdateSession({ testDate: e.target.value })}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-medium focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
              Vedoucí komise
            </label>
            <input
              type="text"
              value={session.chairperson}
              onChange={(e) => void onUpdateSession({ chairperson: e.target.value })}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-medium focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex items-end">
            <label className="flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={session.allowException2CDefault}
                onChange={(e) =>
                  void onUpdateSession({ allowException2CDefault: e.target.checked })
                }
                className="h-5 w-5 rounded border-slate-300 text-blue-700"
              />
              Výjimka 2C (≥ 25 b.)
            </label>
          </div>
        </div>
      </section>

      {/* Main import & manual actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#0f294a] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#173a66] active:scale-95 transition"
          >
            <Upload className="h-4 w-4" />
            Importovat .xlsx / .csv / schránku
          </button>

          <button
            type="button"
            onClick={onAddManual}
            className="inline-flex h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 active:scale-95 transition"
          >
            <UserPlus className="h-4 w-4" />
            Přidat osobu ručně
          </button>
        </div>

        {participants.length > 0 && (
          <button
            type="button"
            onClick={onGoToAttendance}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 active:scale-95 transition"
          >
            Pokračovat na 2. Prezenci
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* HR Templates quick bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-blue-950">
          <FileSpreadsheet className="h-4 w-4 text-blue-700" />
          Šablona pro personální oddělení (hodnost, titul, příjmení, jméno, OEC, datum narození, skupina):
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void downloadTemplate('empty-xlsx')}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-white border border-blue-200 px-2.5 font-bold text-blue-900 hover:bg-blue-100"
          >
            <Download className="h-3.5 w-3.5" />
            Prázdná .xlsx
          </button>
          <button
            type="button"
            onClick={() => void downloadTemplate('empty-csv')}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" />
            Prázdná .csv
          </button>
          <button
            type="button"
            onClick={() => void downloadTemplate('sample-xlsx')}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-white border border-emerald-300 px-2.5 font-bold text-emerald-900 hover:bg-emerald-50"
          >
            <Download className="h-3.5 w-3.5" />
            Vzor .xlsx
          </button>
          <button
            type="button"
            onClick={() => void downloadTemplate('sample-csv')}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" />
            Vzor .csv
          </button>
        </div>
      </div>

      {uncertainGenderCount > 0 && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <span>
            U <strong>{uncertainGenderCount}</strong> osob nebylo možné jednoznačně určit rod (Splnil/Splnila). Klepnutím na tlačítko <strong>M / Ž</strong> jej potvrďte.
          </span>
        </div>
      )}

      {/* Roster table */}
      {participants.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <p className="text-base font-bold text-slate-800">
            Seznam účastníků tohoto termínu je zatím prázdný.
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Naimportujte tabulku od personálního oddělení (Excel/CSV) nebo přidejte osoby ručně.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
              <tr>
                <th className="px-3 py-3 text-left">Poř.</th>
                <th className="px-3 py-3 text-center">St. č.</th>
                <th className="px-3 py-3 text-left">Titul, příjmení</th>
                <th className="px-3 py-3 text-left">Jméno</th>
                <th className="px-3 py-3 text-left">Datum narození</th>
                <th className="px-3 py-3 text-center">Skupina</th>
                <th className="px-3 py-3 text-center">Rod (M/Ž)</th>
                <th className="px-3 py-3 text-center">Prezence</th>
                <th className="px-3 py-3 text-right">Akce</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {participants.map((p) => (
                <tr key={p.id} className={p.genderUncertain ? 'bg-amber-50/50' : 'hover:bg-slate-50'}>
                  <td className="px-3 py-2.5 text-slate-500 tabular-nums">{p.order}</td>
                  <td className="px-3 py-2.5 text-center">
                    {p.startNumber !== null ? (
                      <span className="inline-flex h-7 min-w-[32px] items-center justify-center rounded-lg bg-[#0f294a] px-2 text-xs font-black text-white tabular-nums">
                        #{p.startNumber}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-bold text-slate-900">
                    {p.rank ? <span className="mr-1 font-normal text-slate-500">{p.rank}</span> : null}
                    {formatTitleAndLastName(p.titleBefore, p.lastName)}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-800">{p.firstName}</td>
                  <td className="px-3 py-2.5 tabular-nums text-slate-700">
                    {p.birthDateRaw || <span className="text-xs text-amber-700">chybí</span>}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <select
                      value={p.group}
                      onChange={(e) => void onQuickChangeGroup(p, e.target.value as GroupCode)}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                    >
                      <option value="2">2</option>
                      <option value="2C">2C</option>
                      <option value="3">3</option>
                      <option value="4">4</option>
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => void onQuickToggleGender(p, p.gender === 'M' ? 'F' : 'M')}
                      className={`h-9 min-w-[44px] rounded-lg px-2.5 text-xs font-bold transition ${
                        p.gender === 'F'
                          ? 'bg-pink-100 text-pink-900 border border-pink-300'
                          : 'bg-blue-100 text-blue-900 border border-blue-300'
                      }`}
                    >
                      {p.gender === 'F' ? 'Ž' : 'M'}
                    </button>
                    {p.genderUncertain && (
                      <div className="mt-0.5 text-[10px] font-bold text-amber-800">Zkontrolovat</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        p.attendance === 'present'
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.attendance === 'absent'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {p.attendance === 'present'
                        ? 'Přítomen'
                        : p.attendance === 'absent'
                          ? 'Nepřítomen'
                          : 'Čeká'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditParticipant(p)}
                        title="Upravit osobu"
                        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Odebrat ze seznamu: ${p.lastName} ${p.firstName}?`,
                            )
                          ) {
                            void onDeleteParticipant(p);
                          }
                        }}
                        title="Smazat osobu"
                        className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
