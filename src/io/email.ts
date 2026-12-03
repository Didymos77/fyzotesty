import type { AppSettings, EmailSettingsBackup } from '../types/models';

/**
 * Pomocné funkce pro e-mailový export (čisté, bez závislosti na DB a DOMu kromě
 * funkcí výslovně označených jako prohlížečové).
 *
 * Nic z toho neodesílá e-mail samo – pouze připravuje adresy, přílohy a koncepty.
 */

export interface EmailAttachment {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface ParsedRecipients {
  valid: string[];
  invalid: string[];
}

const EMAIL_RE = /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@<>(),;:"[\]\\.]{2,}$/;

/** "Jméno <a@b.cz>" -> "a@b.cz"; ořízne mezery a odstraní obklopující <>. */
export function normalizeEmail(raw: string): string {
  let value = (raw ?? '').trim();
  const angle = value.match(/<([^<>]+)>\s*$/);
  if (angle) value = angle[1].trim();
  value = value.replace(/^mailto:/i, '').trim();
  return value;
}

export function isValidEmail(raw: string): boolean {
  const value = normalizeEmail(raw);
  if (value.length === 0 || value.length > 254) return false;
  if (!EMAIL_RE.test(value)) return false;
  const [local, domain] = value.split('@');
  if (local.length > 64) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (domain.startsWith('-') || domain.endsWith('-') || domain.includes('..') || domain.startsWith('.')) {
    return false;
  }
  return true;
}

/**
 * Rozdělí text s adresami (čárka, středník, mezera, nový řádek), odstraní duplicity
 * (bez ohledu na velikost písmen; pořadí se zachová) a roztřídí na platné / neplatné.
 */
export function parseRecipientList(input: string | string[] | null | undefined): ParsedRecipients {
  const chunks = Array.isArray(input) ? input : [input ?? ''];
  const tokens = chunks
    .flatMap((c) => String(c ?? '').split(/[\s,;]+/))
    .map((t) => t.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const token of tokens) {
    const email = normalizeEmail(token);
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (isValidEmail(email)) valid.push(email);
    else invalid.push(token);
  }
  return { valid, invalid };
}

/** Výchozí příjemce jako první, za ním další; bez duplicit, jen platné adresy. */
export function combineRecipients(defaultRecipient: string, additional: string[] | string): string[] {
  return parseRecipientList([defaultRecipient, ...(Array.isArray(additional) ? additional : [additional])]).valid;
}

export function emailSettingsFromSettings(settings: Partial<AppSettings> | undefined): EmailSettingsBackup {
  const defaultRecipient = parseRecipientList(settings?.emailDefaultRecipient ?? '').valid[0] ?? '';
  const additional = parseRecipientList(settings?.emailAdditionalRecipients ?? []).valid.filter(
    (a) => a.toLowerCase() !== defaultRecipient.toLowerCase(),
  );
  return {
    defaultRecipient,
    additionalRecipients: additional,
    googleClientId: (settings?.googleClientId ?? '').trim(),
  };
}

/** Obrana proti poškozenému / cizímu JSONu při obnově zálohy. */
export function sanitizeEmailSettingsBackup(raw: unknown): EmailSettingsBackup | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const defaultRecipient = typeof r.defaultRecipient === 'string' ? r.defaultRecipient : '';
  const additionalRecipients = Array.isArray(r.additionalRecipients)
    ? r.additionalRecipients.filter((x): x is string => typeof x === 'string')
    : [];
  const googleClientId = typeof r.googleClientId === 'string' ? r.googleClientId : '';
  const normalized = emailSettingsFromSettings({
    emailDefaultRecipient: defaultRecipient,
    emailAdditionalRecipients: additionalRecipients,
    googleClientId,
  });
  if (!normalized.defaultRecipient && normalized.additionalRecipients.length === 0 && !normalized.googleClientId) {
    return undefined;
  }
  return normalized;
}

/** Google OAuth Client ID má tvar `<číslo>-<řetězec>.apps.googleusercontent.com`. */
export function isPlausibleGoogleClientId(value: string): boolean {
  return /^[0-9]+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(value.trim());
}

export function buildEmailSubject(sessionTitle: string, testDateCz: string): string {
  const title = sessionTitle.trim() || 'Fyzotesty';
  return testDateCz ? `Fyzotesty – ${title} (${testDateCz})` : `Fyzotesty – ${title}`;
}

export function buildEmailBody(attachments: Pick<EmailAttachment, 'fileName'>[]): string {
  const lines = ['Dobrý den,', '', 'v příloze zasílám výstupy z aplikace Fyzotesty:'];
  for (const a of attachments) lines.push(`- ${a.fileName}`);
  lines.push('', 'S pozdravem');
  return lines.join('\r\n');
}

/**
 * mailto: odkaz. Přílohy mailto neumí – slouží jen k předvyplnění adresátů, předmětu a textu.
 */
export function buildMailtoUrl(recipients: string[], subject: string, body: string): string {
  const to = recipients.map((r) => encodeURIComponent(r).replace(/%40/g, '@')).join(',');
  const params = [`subject=${encodeURIComponent(subject)}`, `body=${encodeURIComponent(body)}`];
  return `mailto:${to}?${params.join('&')}`;
}

export function totalAttachmentBytes(attachments: Pick<EmailAttachment, 'bytes'>[]): number {
  return attachments.reduce((sum, a) => sum + a.bytes.byteLength, 0);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace('.', ',')} kB`;
  return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/* ------------------------------------------------------------------ */
/* MIME (pro Gmail koncept)                                           */
/* ------------------------------------------------------------------ */

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function wrapBase64(b64: string): string {
  return b64.replace(/(.{76})/g, '$1\r\n');
}

function encodeHeaderWord(value: string): string {
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  return `=?UTF-8?B?${bytesToBase64(new TextEncoder().encode(value))}?=`;
}

function asciiFallbackName(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
}

function rfc5987(name: string): string {
  return encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

export interface MimeMessageInput {
  to: string[];
  subject: string;
  text: string;
  attachments: EmailAttachment[];
  boundary?: string;
}

/** Sestaví RFC 822 zprávu s přílohami. Neobsahuje hlavičku From (doplní Gmail). */
export function buildMimeMessage(input: MimeMessageInput): string {
  const boundary = input.boundary ?? `fyzotesty_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const lines: string[] = [];
  lines.push('MIME-Version: 1.0');
  if (input.to.length > 0) lines.push(`To: ${input.to.join(', ')}`);
  lines.push(`Subject: ${encodeHeaderWord(input.subject)}`);
  lines.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
  lines.push('');
  lines.push(`--${boundary}`);
  lines.push('Content-Type: text/plain; charset="UTF-8"');
  lines.push('Content-Transfer-Encoding: base64');
  lines.push('');
  lines.push(wrapBase64(bytesToBase64(new TextEncoder().encode(input.text))));
  for (const a of input.attachments) {
    const ascii = asciiFallbackName(a.fileName);
    lines.push(`--${boundary}`);
    lines.push(`Content-Type: ${a.mimeType}; name="${ascii}"`);
    lines.push('Content-Transfer-Encoding: base64');
    lines.push(
      `Content-Disposition: attachment; filename="${ascii}"; filename*=UTF-8''${rfc5987(a.fileName)}`,
    );
    lines.push('');
    lines.push(wrapBase64(bytesToBase64(a.bytes)));
  }
  lines.push(`--${boundary}--`);
  lines.push('');
  return lines.join('\r\n');
}

/* ------------------------------------------------------------------ */
/* Prohlížečové funkce (Web Share API, schránka)                      */
/* ------------------------------------------------------------------ */

export function attachmentsToFiles(attachments: EmailAttachment[]): File[] {
  return attachments.map(
    (a) => new File([a.bytes as unknown as BlobPart], a.fileName, { type: a.mimeType }),
  );
}

/** True, pokud prohlížeč umí sdílet soubory přes Web Share API. */
export function canShareFiles(files: File[]): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.canShare !== 'function') return false;
  try {
    return nav.canShare({ files });
  } catch {
    return false;
  }
}

export type ShareOutcome = 'shared' | 'cancelled' | 'unsupported' | 'failed';

/** Musí se volat přímo z klepnutí uživatele (iPadOS jinak sdílení odmítne). */
export async function shareFiles(files: File[], title: string, text: string): Promise<ShareOutcome> {
  if (!canShareFiles(files)) return 'unsupported';
  try {
    await navigator.share({ files, title, text });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
    return 'failed';
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* spadne na záložní postup */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function downloadAttachments(attachments: EmailAttachment[]): void {
  for (const a of attachments) {
    const url = URL.createObjectURL(new Blob([a.bytes as unknown as BlobPart], { type: a.mimeType }));
    const link = document.createElement('a');
    link.href = url;
    link.download = a.fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
