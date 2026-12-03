import { buildMimeMessage, type EmailAttachment } from './email';

/**
 * Volitelný ONLINE koncept v Gmailu (Google Identity Services + Gmail API).
 *
 * - Skript Googlu se stahuje výhradně po klepnutí uživatele na "Koncept v Gmailu".
 *   Není v index.html, není v precache a aplikace funguje i bez něj (offline).
 * - Vytváří se pouze KONCEPT (drafts.create). Nic se neodesílá; odeslání potvrdí uživatel v Gmailu.
 * - Přístupový token se drží jen v paměti, nikam se neukládá.
 * - Client ID zadává uživatel sám v Nastavení (v repozitáři žádné není).
 */

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const GMAIL_COMPOSE_SCOPE = 'https://www.googleapis.com/auth/gmail.compose';
const DRAFT_UPLOAD_URL =
  'https://gmail.googleapis.com/upload/gmail/v1/users/me/drafts?uploadType=media';

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (overrides?: { prompt?: string }) => void;
}

interface GoogleIdentityWindow {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (resp: TokenResponse) => void;
          error_callback?: (err: { type?: string; message?: string }) => void;
        }) => TokenClient;
      };
    };
  };
}

let gisPromise: Promise<void> | null = null;

export function loadGoogleIdentityServices(): Promise<void> {
  if ((window as unknown as GoogleIdentityWindow).google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisPromise) return gisPromise;
  gisPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      gisPromise = null;
      reject(new Error('Nepodařilo se načíst přihlášení Google (zkontrolujte připojení k internetu).'));
    };
    document.head.appendChild(script);
  });
  return gisPromise;
}

export function requestGmailAccessToken(clientId: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const oauth2 = (window as unknown as GoogleIdentityWindow).google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('Přihlášení Google není načteno.'));
      return;
    }
    const client = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: GMAIL_COMPOSE_SCOPE,
      callback: (resp) => {
        if (resp.access_token) resolve(resp.access_token);
        else reject(new Error(resp.error_description || resp.error || 'Přihlášení Google se nezdařilo.'));
      },
      error_callback: (err) => {
        reject(
          new Error(
            err.type === 'popup_closed'
              ? 'Přihlašovací okno Google bylo zavřeno.'
              : err.type === 'popup_failed_to_open'
                ? 'Prohlížeč zablokoval přihlašovací okno Google.'
                : err.message || 'Přihlášení Google se nezdařilo.',
          ),
        );
      },
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export interface GmailDraftResult {
  draftId: string;
  url: string;
}

export async function createGmailDraft(
  accessToken: string,
  input: { to: string[]; subject: string; text: string; attachments: EmailAttachment[] },
): Promise<GmailDraftResult> {
  const mime = buildMimeMessage(input);
  const response = await fetch(DRAFT_UPLOAD_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'message/rfc822',
    },
    body: mime,
  });
  if (!response.ok) {
    let detail = '';
    try {
      const data = (await response.json()) as { error?: { message?: string } };
      detail = data.error?.message ?? '';
    } catch {
      /* bez detailu */
    }
    throw new Error(`Gmail API: ${response.status}${detail ? ` – ${detail}` : ''}`);
  }
  const data = (await response.json()) as { id?: string };
  return { draftId: data.id ?? '', url: 'https://mail.google.com/mail/u/0/#drafts' };
}

export function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}
