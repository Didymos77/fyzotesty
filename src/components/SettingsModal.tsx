import { useEffect, useState } from 'react';
import { HelpCircle, Mail, Save, Settings, X } from 'lucide-react';
import type { HelpSectionId } from '../help/helpContent';
import { emailSettingsFromSettings, isPlausibleGoogleClientId, parseRecipientList } from '../io/email';
import type { AppSettings } from '../types/models';
import { CertificateTemplateSection } from './CertificateTemplateSection';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onOpenHelp?: (section: HelpSectionId) => void;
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
  onOpenHelp,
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
  const [emailDefault, setEmailDefault] = useState('');
  const [emailAdditional, setEmailAdditional] = useState('');
  const [googleClientId, setGoogleClientId] = useState('');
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
    const email = emailSettingsFromSettings(settings);
    setEmailDefault(email.defaultRecipient);
    setEmailAdditional(email.additionalRecipients.join(', '));
    setGoogleClientId(email.googleClientId);
    setApplyToSession(true);
  }, [open, settings]);

  const defaultParsed = parseRecipientList(emailDefault);
  const additionalParsed = parseRecipientList(emailAdditional);
  const emailInvalid = [...defaultParsed.invalid, ...additionalParsed.invalid];
  const clientIdInvalid = googleClientId.trim() !== '' && !isPlausibleGoogleClientId(googleClientId);
  const defaultTooMany = defaultParsed.valid.length + defaultParsed.invalid.length > 1;

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailInvalid.length > 0 || clientIdInvalid || defaultTooMany) return;
    setSaving(true);
    try {
      const orgHeaderLines: [string, string, string] = [line1.trim(), line2.trim(), line3.trim()];
      await onSave({
        orgHeaderLines,
        location: location.trim(),
        chairperson: chairperson.trim(),
        printTotalInHeader,
        allowException2CDefault,
        emailDefaultRecipient: defaultParsed.valid[0] ?? '',
        emailAdditionalRecipients: additionalParsed.valid.filter(
          (a) => a.toLowerCase() !== (defaultParsed.valid[0] ?? '').toLowerCase(),
        ),
        googleClientId: googleClientId.trim(),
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
          <div className="flex items-center gap-1">
            {onOpenHelp && (
              <button
                type="button"
                onClick={() => onOpenHelp('certificate')}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-[#0f294a] hover:bg-slate-100"
              >
                <HelpCircle className="h-4 w-4" />
                Nápověda
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Zavřít"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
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

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Mail className="h-4 w-4 text-[#0f294a]" />
              E-mailový export
            </div>
            <p className="text-xs text-slate-600">
              Adresy se ukládají jen do tohoto zařízení (a do JSON zálohy). Aplikace nikdy neodešle e-mail
              sama – odeslání vždy potvrzujete vy v aplikaci Mail.
              {onOpenHelp && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => onOpenHelp('email')}
                    className="font-semibold text-blue-700 underline"
                  >
                    Nápověda k e-mailu
                  </button>
                </>
              )}
            </p>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Výchozí příjemce
              </label>
              <input
                type="text"
                inputMode="email"
                autoComplete="off"
                value={emailDefault}
                onChange={(e) => setEmailDefault(e.target.value)}
                placeholder="prijemce@example.cz"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
              {defaultTooMany && (
                <p className="mt-1 text-xs font-semibold text-red-700">
                  Sem patří jedna adresa; další zadejte do pole níže.
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Další příjemci (volitelné)
              </label>
              <input
                type="text"
                inputMode="email"
                autoComplete="off"
                value={emailAdditional}
                onChange={(e) => setEmailAdditional(e.target.value)}
                placeholder="dalsi@example.cz, jina@example.cz"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
              {emailInvalid.length > 0 && (
                <p className="mt-1 text-xs font-semibold text-red-700">
                  Neplatná adresa: {emailInvalid.join(', ')}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Google OAuth Client ID (volitelné, jen pro online koncept v Gmailu)
              </label>
              <input
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                value={googleClientId}
                onChange={(e) => setGoogleClientId(e.target.value)}
                placeholder="………apps.googleusercontent.com"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
              {clientIdInvalid && (
                <p className="mt-1 text-xs font-semibold text-red-700">
                  Client ID má tvar „číslo-řetězec.apps.googleusercontent.com“.
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500">
                Prázdné = funkce vypnutá (výchozí). Nezadávejte klientské tajemství (client secret) – není
                potřeba.
              </p>
            </div>
          </div>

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
            disabled={saving || emailInvalid.length > 0 || clientIdInvalid || defaultTooMany}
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
