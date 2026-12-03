import Dexie, { type Table } from 'dexie';
import {
  CERTIFICATE_TEMPLATE_ID,
  type AppSettings,
  type CertificateTemplateAsset,
  type CertificateTemplateBackup,
  type EmailSettingsBackup,
  type Participant,
  type TestSession,
} from '../types/models';
import { templateFromBackup, templateToBackup } from '../io/certificate-template';
import { emailSettingsFromSettings, sanitizeEmailSettingsBackup } from '../io/email';
import { createUuid, getTodayIso } from '../utils/format';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  orgHeaderLines: ['', '', ''],
  location: '',
  chairperson: '',
  printTotalInHeader: true,
  allowException2CDefault: false,
  emailDefaultRecipient: '',
  emailAdditionalRecipients: [],
  googleClientId: '',
};

export class FyzotestyDatabase extends Dexie {
  sessions!: Table<TestSession, string>;
  participants!: Table<Participant, string>;
  settings!: Table<AppSettings, string>;
  assets!: Table<CertificateTemplateAsset, string>;

  constructor() {
    super('fyzotesty_db');
    this.version(1).stores({
      sessions: 'id, testDate, updatedAt',
      participants: 'id, sessionId, [sessionId+order], [sessionId+startNumber]',
      settings: 'id',
    });
    this.version(2).stores({
      sessions: 'id, testDate, updatedAt',
      participants: 'id, sessionId, [sessionId+order], [sessionId+startNumber]',
      settings: 'id',
      assets: 'id',
    });
  }
}

export const db = new FyzotestyDatabase();

export async function getOrCreateSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('default');
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function getCertificateTemplate(): Promise<CertificateTemplateAsset | undefined> {
  return db.assets.get(CERTIFICATE_TEMPLATE_ID);
}

export async function saveCertificateTemplate(asset: CertificateTemplateAsset): Promise<void> {
  await db.assets.put(asset);
}

export async function removeCertificateTemplate(): Promise<void> {
  await db.assets.delete(CERTIFICATE_TEMPLATE_ID);
}

export async function saveSettings(patch: Partial<Omit<AppSettings, 'id'>>): Promise<AppSettings> {
  const current = await getOrCreateSettings();
  const next: AppSettings = {
    ...current,
    ...patch,
    id: 'default',
  };
  await db.settings.put(next);
  return next;
}

export async function createSession(
  partial?: Partial<Pick<TestSession, 'title' | 'testDate' | 'location' | 'chairperson' | 'orgHeaderLines' | 'allowException2CDefault'>>,
): Promise<TestSession> {
  const settings = await getOrCreateSettings();
  const now = new Date().toISOString();
  const testDate = partial?.testDate || getTodayIso();
  const session: TestSession = {
    id: createUuid(),
    title: partial?.title?.trim() || `Prověrky uchazečů ${testDate}`,
    testDate,
    location: partial?.location ?? settings.location,
    orgHeaderLines: partial?.orgHeaderLines ?? [...settings.orgHeaderLines] as [string, string, string],
    chairperson: partial?.chairperson ?? settings.chairperson,
    allowException2CDefault: partial?.allowException2CDefault ?? settings.allowException2CDefault,
    activeDiscipline: 'test_1',
    createdAt: now,
    updatedAt: now,
  };
  await db.sessions.add(session);
  return session;
}

export async function updateSession(
  sessionId: string,
  patch: Partial<Omit<TestSession, 'id' | 'createdAt'>>,
): Promise<void> {
  await db.sessions.update(sessionId, {
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteSession(sessionId: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.participants, async () => {
    await db.participants.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}

export async function touchSessionUpdated(sessionId: string): Promise<void> {
  await db.sessions.update(sessionId, { updatedAt: new Date().toISOString() });
}

export interface SessionBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  session: TestSession;
  participants: Participant[];
  certificateTemplate?: CertificateTemplateBackup;
  emailSettings?: EmailSettingsBackup;
}

export async function getEmailSettingsBackup(): Promise<EmailSettingsBackup | undefined> {
  const settings = await db.settings.get('default');
  if (!settings) return undefined;
  const email = emailSettingsFromSettings(settings);
  if (!email.defaultRecipient && email.additionalRecipients.length === 0 && !email.googleClientId) {
    return undefined;
  }
  return email;
}

export async function buildSessionBackup(sessionId: string): Promise<SessionBackupPayload> {
  const session = await db.sessions.get(sessionId);
  if (!session) throw new Error('Termín nebyl nalezen.');
  const participants = await db.participants
    .where('sessionId')
    .equals(sessionId)
    .sortBy('order');

  const template = await getCertificateTemplate();
  const emailSettings = await getEmailSettingsBackup();

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    session,
    participants,
    ...(template ? { certificateTemplate: templateToBackup(template) } : {}),
    ...(emailSettings ? { emailSettings } : {}),
  };
}

export async function restoreSessionBackup(payload: SessionBackupPayload): Promise<TestSession> {
  if (!payload || payload.schemaVersion !== 1 || !payload.session || !Array.isArray(payload.participants)) {
    throw new Error('Neplatný formát JSON zálohy termínu.');
  }

  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  const now = new Date().toISOString();
  const newSessionId = createUuid();
  const restoredSession: TestSession = {
    ...payload.session,
    id: newSessionId,
    title: payload.session.title || `Obnovený termín ${payload.session.testDate}`,
    location: text(payload.session.location),
    chairperson: text(payload.session.chairperson),
    orgHeaderLines: [
      text(payload.session.orgHeaderLines?.[0]),
      text(payload.session.orgHeaderLines?.[1]),
      text(payload.session.orgHeaderLines?.[2]),
    ],
    updatedAt: now,
    lastBackupAt: payload.exportedAt || now,
  };

  const restoredParticipants: Participant[] = payload.participants.map((p, idx) => ({
    ...p,
    rank: text(p.rank),
    titleBefore: text(p.titleBefore),
    lastName: text(p.lastName),
    firstName: text(p.firstName),
    serviceId: text(p.serviceId),
    birthDateRaw: text(p.birthDateRaw),
    note: text(p.note),
    id: createUuid(),
    sessionId: newSessionId,
    order: typeof p.order === 'number' ? p.order : idx + 1,
    startNumber: typeof p.startNumber === 'number' ? p.startNumber : null,
    attendance: p.attendance ?? 'present',
    performances: p.performances ?? {},
    updatedAt: now,
  }));

  let restoredTemplate: CertificateTemplateAsset | null = null;
  if (payload.certificateTemplate?.dataBase64 && !(await getCertificateTemplate())) {
    try {
      restoredTemplate = await templateFromBackup(payload.certificateTemplate);
    } catch {
      restoredTemplate = null;
    }
  }

  const restoredEmail = sanitizeEmailSettingsBackup(payload.emailSettings);
  const currentSettings = await getOrCreateSettings();
  const currentEmail = emailSettingsFromSettings(currentSettings);
  const emailPatch: Partial<AppSettings> = {};
  if (restoredEmail) {
    if (!currentEmail.defaultRecipient && restoredEmail.defaultRecipient) {
      emailPatch.emailDefaultRecipient = restoredEmail.defaultRecipient;
      if (currentEmail.additionalRecipients.length === 0) {
        emailPatch.emailAdditionalRecipients = restoredEmail.additionalRecipients;
      }
    }
    if (!currentEmail.googleClientId && restoredEmail.googleClientId) {
      emailPatch.googleClientId = restoredEmail.googleClientId;
    }
  }

  await db.transaction('rw', db.sessions, db.participants, db.assets, db.settings, async () => {
    await db.sessions.add(restoredSession);
    if (Object.keys(emailPatch).length > 0) {
      await db.settings.put({ ...currentSettings, ...emailPatch, id: 'default' });
    }
    if (restoredParticipants.length > 0) {
      await db.participants.bulkAdd(restoredParticipants);
    }
    if (restoredTemplate) {
      await db.assets.put(restoredTemplate);
    }
  });

  return restoredSession;
}

/**
 * Sort participants for field entry:
 * - Participants with a startNumber come first, sorted ascending by startNumber
 * - Others sorted by order
 */
export function sortParticipantsForField(list: Participant[]): Participant[] {
  return [...list].sort((a, b) => {
    if (a.startNumber !== null && b.startNumber !== null) {
      if (a.startNumber !== b.startNumber) return a.startNumber - b.startNumber;
    } else if (a.startNumber !== null) {
      return -1;
    } else if (b.startNumber !== null) {
      return 1;
    }
    return a.order - b.order;
  });
}
