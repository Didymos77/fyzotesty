import { describe, expect, it } from 'vitest';
import {
  buildEmailBody,
  buildEmailSubject,
  buildMailtoUrl,
  buildMimeMessage,
  combineRecipients,
  emailSettingsFromSettings,
  formatBytes,
  isPlausibleGoogleClientId,
  isValidEmail,
  normalizeEmail,
  parseRecipientList,
  sanitizeEmailSettingsBackup,
} from './email';

describe('e-mail recipient validation and normalization (placeholder addresses only)', () => {
  it('normalizes display-name and mailto forms', () => {
    expect(normalizeEmail('  Jan Vzorový <prijemce@example.cz> ')).toBe('prijemce@example.cz');
    expect(normalizeEmail('mailto:prijemce@example.cz')).toBe('prijemce@example.cz');
  });

  it('accepts plausible and rejects broken addresses', () => {
    expect(isValidEmail('prijemce@example.cz')).toBe(true);
    expect(isValidEmail('jmeno.prijmeni+test@sub.example.cz')).toBe(true);
    for (const bad of ['', 'prijemce', 'prijemce@', '@example.cz', 'a@b', 'a b@example.cz', 'a..b@example.cz', '.a@example.cz', 'a@example..cz', 'a@-example.cz']) {
      expect(isValidEmail(bad), bad).toBe(false);
    }
  });

  it('splits on comma, semicolon, whitespace and newlines; dedupes case-insensitively', () => {
    const r = parseRecipientList('prijemce@example.cz; Prijemce@Example.cz,\n dalsi@example.cz  spatne');
    expect(r.valid).toEqual(['prijemce@example.cz', 'dalsi@example.cz']);
    expect(r.invalid).toEqual(['spatne']);
  });

  it('combines default recipient first, then extras, without duplicates or invalid values', () => {
    expect(
      combineRecipients('prijemce@example.cz', ['dalsi@example.cz', 'PRIJEMCE@example.cz', 'nonsense']),
    ).toEqual(['prijemce@example.cz', 'dalsi@example.cz']);
    expect(combineRecipients('', [])).toEqual([]);
  });

  it('derives e-mail settings tolerant to missing fields (older IndexedDB records)', () => {
    expect(emailSettingsFromSettings({})).toEqual({
      defaultRecipient: '',
      additionalRecipients: [],
      googleClientId: '',
    });
    expect(
      emailSettingsFromSettings({
        emailDefaultRecipient: ' prijemce@example.cz ',
        emailAdditionalRecipients: ['prijemce@example.cz', 'dalsi@example.cz'],
        googleClientId: ' 123-abc.apps.googleusercontent.com ',
      }),
    ).toEqual({
      defaultRecipient: 'prijemce@example.cz',
      additionalRecipients: ['dalsi@example.cz'],
      googleClientId: '123-abc.apps.googleusercontent.com',
    });
  });

  it('sanitizes e-mail settings from a (possibly foreign) JSON backup', () => {
    expect(sanitizeEmailSettingsBackup(undefined)).toBeUndefined();
    expect(sanitizeEmailSettingsBackup('x')).toBeUndefined();
    expect(sanitizeEmailSettingsBackup({ defaultRecipient: 42, additionalRecipients: 'x' })).toBeUndefined();
    expect(
      sanitizeEmailSettingsBackup({
        defaultRecipient: 'prijemce@example.cz',
        additionalRecipients: ['dalsi@example.cz', 7, 'bad'],
        googleClientId: '',
      }),
    ).toEqual({ defaultRecipient: 'prijemce@example.cz', additionalRecipients: ['dalsi@example.cz'], googleClientId: '' });
  });

  it('recognizes plausible Google client ids only', () => {
    expect(isPlausibleGoogleClientId('1234567890-abcdef.apps.googleusercontent.com')).toBe(true);
    expect(isPlausibleGoogleClientId('abc')).toBe(false);
    expect(isPlausibleGoogleClientId('GOCSPX-secretlooking')).toBe(false);
  });
});

describe('e-mail text, mailto and MIME', () => {
  it('builds subject and body without personal data', () => {
    expect(buildEmailSubject('Prověrky 1', '1. 12. 2026')).toBe('Fyzotesty – Prověrky 1 (1. 12. 2026)');
    const body = buildEmailBody([{ fileName: 'a.pdf' }, { fileName: 'b.xlsx' }]);
    expect(body).toContain('- a.pdf');
    expect(body).toContain('- b.xlsx');
  });

  it('builds a mailto URL with encoded subject/body and plain recipients', () => {
    const url = buildMailtoUrl(['prijemce@example.cz', 'dalsi@example.cz'], 'Výsledky & test', 'Řádek 1\r\nŘádek 2');
    expect(url.startsWith('mailto:prijemce@example.cz,dalsi@example.cz?subject=')).toBe(true);
    expect(url).toContain('subject=V%C3%BDsledky%20%26%20test');
    expect(url).toContain('%0D%0A');
    expect(url).not.toContain(' ');
  });

  it('builds a multipart MIME message with base64 attachments and UTF-8 filename', () => {
    const mime = buildMimeMessage({
      to: ['prijemce@example.cz'],
      subject: 'Výsledky',
      text: 'Dobrý den',
      boundary: 'BOUNDARY',
      attachments: [
        { fileName: 'osvědčení.pdf', mimeType: 'application/pdf', bytes: new Uint8Array([1, 2, 3, 250]) },
      ],
    });
    expect(mime).toContain('To: prijemce@example.cz');
    expect(mime).toMatch(/Subject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=/);
    expect(mime).toContain('Content-Type: multipart/mixed; boundary="BOUNDARY"');
    expect(mime).toContain('filename="osvedceni.pdf"');
    expect(mime).toContain("filename*=UTF-8''osv%C4%9Bd%C4%8Den%C3%AD.pdf");
    expect(mime).toContain(btoa(String.fromCharCode(1, 2, 3, 250)));
    expect(mime.trimEnd().endsWith('--BOUNDARY--')).toBe(true);
    expect(mime).not.toMatch(/^From:/m);
  });

  it('handles large attachments without stack overflow', () => {
    const big = new Uint8Array(2 * 1024 * 1024).fill(65);
    const mime = buildMimeMessage({
      to: [],
      subject: 'x',
      text: 'y',
      boundary: 'B',
      attachments: [{ fileName: 'big.bin', mimeType: 'application/octet-stream', bytes: big }],
    });
    expect(mime.length).toBeGreaterThan(2_700_000);
  });

  it('formats byte sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2,0 kB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3,0 MB');
  });
});
