import { useEffect, useMemo, useState } from 'react';
import {
  Clipboard,
  Download,
  FileDown,
  Mail,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  attachmentsToFiles,
  buildEmailBody,
  buildEmailSubject,
  buildMailtoUrl,
  canShareFiles,
  combineRecipients,
  copyTextToClipboard,
  downloadAttachments,
  emailSettingsFromSettings,
  formatBytes,
  isPlausibleGoogleClientId,
  parseRecipientList,
  shareFiles,
  totalAttachmentBytes,
  type EmailAttachment,
} from '../io/email';
import { EMAIL_EXPORT_LABELS, type EmailExportKind } from '../io/export-attachments';
import {
  createGmailDraft,
  isOffline,
  loadGoogleIdentityServices,
  requestGmailAccessToken,
} from '../io/gmail-draft';
import type { AppSettings, TestSession } from '../types/models';
import { formatCzechDate } from '../utils/format';

interface EmailExportDialogProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  session: TestSession;
  initialKind: EmailExportKind;
  /** Popisek pro volbu jednoho osvědčení (např. jméno účastníka); bez něj volba není nabídnuta. */
  singleLabel?: string;
  availableKinds: EmailExportKind[];
  certificateCount: number;
  buildAttachments: (kind: EmailExportKind) => Promise<EmailAttachment[]>;
  onOpenSettings: () => void;
  onToast: (text: string, tone?: 'success' | 'info' | 'warning') => void;
}

const GMAIL_WARN_BYTES = 20 * 1024 * 1024;

export function EmailExportDialog({
  open,
  onClose,
  settings,
  session,
  initialKind,
  singleLabel,
  availableKinds,
  certificateCount,
  buildAttachments,
  onOpenSettings,
  onToast,
}: EmailExportDialogProps) {
  const [kind, setKind] = useState<EmailExportKind>(initialKind);
  const [attachments, setAttachments] = useState<EmailAttachment[] | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const [oneOffText, setOneOffText] = useState('');
  const [gmailReady, setGmailReady] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind(initialKind);
    setAttachments(null);
    setExcluded(new Set());
    setOneOffText('');
    setGmailReady(false);
    setMessage(null);
  }, [open, initialKind]);

  const emailCfg = useMemo(() => emailSettingsFromSettings(settings), [settings]);
  const configured = useMemo(
    () => combineRecipients(emailCfg.defaultRecipient, emailCfg.additionalRecipients),
    [emailCfg],
  );
  const oneOff = useMemo(() => parseRecipientList(oneOffText), [oneOffText]);

  const recipients = useMemo(() => {
    const base = configured.filter((r) => !excluded.has(r.toLowerCase()));
    return combineRecipients('', [...base, ...oneOff.valid]);
  }, [configured, excluded, oneOff.valid]);

  const files = useMemo(() => (attachments ? attachmentsToFiles(attachments) : []), [attachments]);
  const shareSupported = useMemo(() => files.length > 0 && canShareFiles(files), [files]);

  const subject = buildEmailSubject(session.title, formatCzechDate(session.testDate));
  const body = attachments ? buildEmailBody(attachments) : '';
  const totalBytes = attachments ? totalAttachmentBytes(attachments) : 0;
  const clientId = emailCfg.googleClientId;
  const gmailConfigured = clientId.length > 0 && isPlausibleGoogleClientId(clientId);

  if (!open) return null;

  const toggleRecipient = (addr: string) => {
    setExcluded((prev) => {
      const next = new Set(prev);
      const key = addr.toLowerCase();
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectKind = (next: EmailExportKind) => {
    setKind(next);
    setAttachments(null);
    setMessage(null);
  };

  const prepare = async () => {
    setPreparing(true);
    setMessage(null);
    try {
      const result = await buildAttachments(kind);
      setAttachments(result);
      if (result.length === 0) setMessage('Nebylo co připravit.');
    } catch (err) {
      setMessage(`Chyba při přípravě příloh: ${err instanceof Error ? err.message : 'neznámá chyba'}`);
    } finally {
      setPreparing(false);
    }
  };

  const copyRecipients = async () => {
    if (recipients.length === 0) {
      onToast('Není žádný příjemce ke zkopírování.', 'warning');
      return;
    }
    const ok = await copyTextToClipboard(recipients.join(', '));
    onToast(
      ok
        ? 'Příjemci zkopírováni – vložte je v e-mailu do pole „Komu“.'
        : 'Kopírování se nezdařilo – opište adresy ručně.',
      ok ? 'success' : 'warning',
    );
  };

  const handleShare = async () => {
    const outcome = await shareFiles(files, subject, body);
    if (outcome === 'shared') {
      onToast('Sdílecí panel byl použit. Odeslání potvrzujete v aplikaci Mail.', 'success');
    } else if (outcome === 'unsupported') {
      setMessage('Tento prohlížeč neumí sdílet soubory. Použijte „Stáhnout přílohy“.');
    } else if (outcome === 'failed') {
      setMessage(
        'Sdílecí panel se nepodařilo otevřít (iPad ho povolí jen přímo po klepnutí). Zkuste to znovu, nebo použijte „Stáhnout přílohy“.',
      );
    }
  };

  const handleDownload = () => {
    if (!attachments) return;
    downloadAttachments(attachments);
    onToast('Přílohy staženy do zařízení (offline).');
  };

  const handleMailto = () => {
    if (!attachments) return;
    window.location.href = buildMailtoUrl(recipients, subject, body);
  };

  const handleGmailLoad = async () => {
    setBusy('Načítám přihlášení Google…');
    setMessage(null);
    try {
      await loadGoogleIdentityServices();
      setGmailReady(true);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Načtení přihlášení Google se nezdařilo.');
    } finally {
      setBusy(null);
    }
  };

  const handleGmailDraft = async () => {
    if (!attachments) return;
    const ok = window.confirm(
      `Vytvořit KONCEPT v Gmailu?\n\nPříjemci: ${recipients.join(', ') || '(žádní)'}\nPřílohy: ${attachments
        .map((a) => a.fileName)
        .join(', ')}\n\nNic se neodešle – e-mail odešlete sami v Gmailu.`,
    );
    if (!ok) return;
    setBusy('Vytvářím koncept v Gmailu…');
    setMessage(null);
    try {
      const token = await requestGmailAccessToken(clientId);
      await createGmailDraft(token, { to: recipients, subject, text: body, attachments });
      onToast('Koncept vytvořen v Gmailu. Zkontrolujte jej a odešlete ručně ve složce Koncepty.', 'success');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Vytvoření konceptu se nezdařilo.');
    } finally {
      setBusy(null);
    }
  };

  const btnBase =
    'inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold disabled:opacity-40';
  const btnPrimary = `${btnBase} bg-[#0f294a] text-white hover:bg-[#173a66]`;
  const btnSecondary = `${btnBase} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;

  const kindOptions = availableKinds.filter((k) => k !== 'certificate_single' || singleLabel);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Odeslat e-mailem"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Mail className="h-5 w-5 text-[#0f294a]" />
            <h2 className="text-lg font-bold text-slate-900">Odeslat e-mailem</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <p className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Nic se neodešle automaticky.</strong> Aplikace jen připraví přílohy. E-mail vždy
              odesíláte vy sami v aplikaci Mail (nebo v Gmailu) po kontrole příjemců a příloh.
            </span>
          </p>

          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">1. Co poslat</h3>
            <div className="flex flex-wrap gap-2">
              {kindOptions.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => selectKind(k)}
                  className={`min-h-10 rounded-xl border px-3 text-xs font-bold ${
                    kind === k
                      ? 'border-[#0f294a] bg-[#0f294a] text-white'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {k === 'certificate_single' && singleLabel
                    ? `Osvědčení: ${singleLabel}`
                    : EMAIL_EXPORT_LABELS[k]}
                  {(k === 'certs_bulk_pdf' || k === 'certs_zip') && ` (${certificateCount})`}
                </button>
              ))}
            </div>
            {(kind === 'certs_bulk_pdf' || kind === 'certs_zip') && (
              <p className="text-xs text-slate-500">
                Rozsah osvědčení se řídí volbou „Rozsah osvědčení“ na stránce Výsledky.
              </p>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">2. Příjemci</h3>
            {configured.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-950">
                <span>
                  <strong>Příjemce zatím není nastaven.</strong> Zadejte výchozího příjemce v Nastavení
                  (uloží se jen do tohoto zařízení).
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-900 px-3 font-bold text-white"
                >
                  <SettingsIcon className="h-3.5 w-3.5" />
                  Nastavení
                </button>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {configured.map((addr, i) => (
                  <li key={addr}>
                    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        checked={!excluded.has(addr.toLowerCase())}
                        onChange={() => toggleRecipient(addr)}
                        className="h-5 w-5 rounded border-slate-300"
                      />
                      <span className="break-all">{addr}</span>
                      {i === 0 && (
                        <span className="rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-900">
                          výchozí
                        </span>
                      )}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <div>
              <input
                type="text"
                inputMode="email"
                value={oneOffText}
                onChange={(e) => setOneOffText(e.target.value)}
                placeholder="Jednorázově přidat další adresy (oddělte čárkou)"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
              {oneOff.invalid.length > 0 && (
                <p className="mt-1 text-xs font-semibold text-red-700">
                  Neplatná adresa: {oneOff.invalid.join(', ')}
                </p>
              )}
            </div>
            <p className="text-xs text-slate-600">
              Adresáti e-mailu:{' '}
              <strong className="break-all text-slate-900">
                {recipients.length > 0 ? recipients.join(', ') : '— nikdo —'}
              </strong>
            </p>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              3. Připravit přílohy a odeslat
            </h3>
            {!attachments ? (
              <button type="button" disabled={preparing} onClick={() => void prepare()} className={btnPrimary}>
                <FileDown className="h-4 w-4" />
                {preparing ? 'Připravuji přílohy…' : 'Připravit přílohy'}
              </button>
            ) : (
              <div className="space-y-3">
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
                  {attachments.map((a) => (
                    <li key={a.fileName} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="break-all font-semibold text-slate-900">{a.fileName}</span>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">
                        {formatBytes(a.bytes.byteLength)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!shareSupported || !!busy}
                    onClick={() => void handleShare()}
                    className={btnPrimary}
                  >
                    <Send className="h-4 w-4" />
                    Otevřít sdílecí panel (Mail)
                  </button>
                  <button type="button" disabled={recipients.length === 0} onClick={() => void copyRecipients()} className={btnSecondary}>
                    <Clipboard className="h-4 w-4" />
                    Zkopírovat příjemce
                  </button>
                  <button type="button" onClick={handleDownload} className={btnSecondary}>
                    <Download className="h-4 w-4" />
                    Stáhnout přílohy
                  </button>
                  <button type="button" onClick={handleMailto} className={btnSecondary}>
                    <Mail className="h-4 w-4" />
                    Nový e-mail s příjemci (bez příloh)
                  </button>
                </div>

                <p className="text-xs text-slate-600">
                  {shareSupported
                    ? 'Sdílecí panel iPadu neumí předvyplnit příjemce: nejdřív klepněte na „Zkopírovat příjemce“, poté otevřete panel, zvolte Mail a adresy vložte do pole „Komu“. Odeslání potvrdíte v Mailu.'
                    : 'Sdílení souborů tento prohlížeč nepodporuje (nebo je potřeba iPad / Safari). Použijte „Stáhnout přílohy“ a přiložte je k e-mailu ručně; „Nový e-mail s příjemci“ předvyplní jen adresy, předmět a text.'}
                </p>

                {gmailConfigured && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-xs font-bold uppercase text-slate-600">
                      Volitelné, online: koncept v Gmailu
                    </div>
                    <p className="text-xs text-slate-600">
                      Vytvoří pouze koncept s přílohami ve vašem Gmailu. Odeslání potvrdíte v Gmailu. Vyžaduje
                      internet a přihlášení k Google; skript Googlu se stáhne až po klepnutí.
                    </p>
                    {totalBytes > GMAIL_WARN_BYTES && (
                      <p className="text-xs font-semibold text-red-700">
                        Přílohy mají {formatBytes(totalBytes)} – Gmail povoluje cca 25 MB.
                      </p>
                    )}
                    {!gmailReady ? (
                      <button
                        type="button"
                        disabled={!!busy || isOffline()}
                        onClick={() => void handleGmailLoad()}
                        className={btnSecondary}
                      >
                        {isOffline() ? 'Offline – Gmail nedostupný' : 'Připravit přihlášení Google'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!!busy || isOffline()}
                        onClick={() => void handleGmailDraft()}
                        className={btnPrimary}
                      >
                        <Mail className="h-4 w-4" />
                        Vytvořit koncept v Gmailu
                      </button>
                    )}
                  </div>
                )}
                {!gmailConfigured && clientId.length > 0 && (
                  <p className="text-xs font-semibold text-red-700">
                    Google Client ID v Nastavení nemá platný tvar – koncept v Gmailu je vypnutý.
                  </p>
                )}
              </div>
            )}

            {busy && <p className="animate-pulse text-xs font-bold text-blue-700">{busy}</p>}
            {message && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950" role="status">
                {message}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
