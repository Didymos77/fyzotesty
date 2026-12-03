import { useEffect, useState } from 'react';
import { Save, Settings, X } from 'lucide-react';
import type { AppSettings } from '../types/models';
import { CertificateTemplateSection } from './CertificateTemplateSection';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (patch: Omit<AppSettings, 'id'>) => Promise<void>;
  activeSessionTitle?: string;
  onApplyToActiveSession?: (patch: {
    orgHeaderLines: [string, string, string];
    location: string;
    chairperson: string;
  }) => Promise<void>;
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onSave,
  activeSessionTitle,
  onApplyToActiveSession,
}: SettingsModalProps) {
  const [line1, setLine1] = useState(settings.orgHeaderLines[0]);
  const [line2, setLine2] = useState(settings.orgHeaderLines[1]);
  const [line3, setLine3] = useState(settings.orgHeaderLines[2]);
  const [location, setLocation] = useState(settings.location);
  const [chairperson, setChairperson] = useState(settings.chairperson);
  const [printTotalInHeader, setPrintTotalInHeader] = useState(settings.printTotalInHeader);
  const [allowException2CDefault, setAllowException2CDefault] = useState(
    settings.allowException2CDefault,
  );
  const [applyToSession, setApplyToSession] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLine1(settings.orgHeaderLines[0]);
    setLine2(settings.orgHeaderLines[1]);
    setLine3(settings.orgHeaderLines[2]);
    setLocation(settings.location);
    setChairperson(settings.chairperson);
    setPrintTotalInHeader(settings.printTotalInHeader);
    setAllowException2CDefault(settings.allowException2CDefault);
    setApplyToSession(true);
  }, [open, settings]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const orgHeaderLines: [string, string, string] = [line1.trim(), line2.trim(), line3.trim()];
      await onSave({
        orgHeaderLines,
        location: location.trim(),
        chairperson: chairperson.trim(),
        printTotalInHeader,
        allowException2CDefault,
      });
      if (applyToSession && onApplyToActiveSession) {
        await onApplyToActiveSession({
          orgHeaderLines,
          location: location.trim(),
          chairperson: chairperson.trim(),
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Settings className="h-5 w-5 text-[#0f294a]" />
            <h2 className="text-lg font-bold text-slate-900">
              Nastavení útvaru, komise a tisku osvědčení
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Záhlaví útvaru na osvědčení (3 řádky)
            </label>
            <div className="space-y-2">
              <input
                type="text"
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                placeholder="Řádek 1 (název útvaru)"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
              <input
                type="text"
                value={line2}
                onChange={(e) => setLine2(e.target.value)}
                placeholder="Řádek 2 (nadřízený útvar)"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
              <input
                type="text"
                value={line3}
                onChange={(e) => setLine3(e.target.value)}
                placeholder="Řádek 3 (sídlo)"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Místo (do věty „V … dne …“)
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="např. Praze"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Vedoucí komise
              </label>
              <input
                type="text"
                value={chairperson}
                onChange={(e) => setChairperson(e.target.value)}
                placeholder="titul a jméno vedoucího komise"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={printTotalInHeader}
                onChange={(e) => setPrintTotalInHeader(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-300 text-blue-700"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Tisknout celkový součet bodů slabě vpravo nahoře
                </div>
                <div className="text-xs text-slate-500">
                  Interní šedá poznámka součtu bodů v záhlaví osvědčení (dle vzoru).
                </div>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={allowException2CDefault}
                onChange={(e) => setAllowException2CDefault(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-300 text-blue-700"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Výchozí povolení výjimky 2C pro nové termíny (≥ 25 b.)
                </div>
                <div className="text-xs text-slate-500">
                  Lze kdykoliv přepnout pro konkrétní termín nebo jednotlivého uchazeče.
                </div>
              </div>
            </label>

            <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-900">
              <strong>Tiskové pravidlo:</strong> Aplikace sama <strong>nikdy nevkládá podpis ani razítko</strong>. Podpis a razítko mohou být jen v šabloně, kterou nahrajete na zařízení, nebo se doplní ručně na papír. U výsledku <strong>Nesplnil / Nesplnila</strong> zůstává platnost prázdná.
            </p>
          </div>

          <CertificateTemplateSection />

          {activeSessionTitle && onApplyToActiveSession && (
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={applyToSession}
                onChange={(e) => setApplyToSession(e.target.checked)}
                className="h-5 w-5 rounded border-slate-300 text-blue-700"
              />
              Použít změny útvaru, místa a vedoucího také na právě otevřený termín ({activeSessionTitle})
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Zrušit
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0f294a] px-5 text-sm font-semibold text-white hover:bg-[#173a66] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            Uložit nastavení
          </button>
        </div>
      </form>
    </div>
  );
}
