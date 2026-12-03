export type GroupCode = '2' | '2C' | '3' | '4';
export type Gender = 'M' | 'F';
export type DisciplineId = 'test_1' | 'test_3' | 'test_4' | 'test_5';
export type AttendanceStatus = 'pending' | 'present' | 'absent';
export type PerformanceStatus = 'ok' | 'dns_dnf';

export interface ShuttlePerformance {
  tenthsSec: number; // e.g., 108 = 10,8 s
  status: PerformanceStatus;
}

export interface RepsPerformance {
  reps: number;
  status: PerformanceStatus;
}

export interface RunPerformance {
  totalSec: number; // e.g., 239 = 3:59
  status: PerformanceStatus;
}

export interface Performances {
  test_1?: ShuttlePerformance;
  test_3?: RepsPerformance;
  test_4?: RepsPerformance;
  test_5?: RunPerformance;
}

export interface TestSession {
  id: string;
  title: string;
  testDate: string; // ISO "YYYY-MM-DD"
  location: string; // e.g. "Praze"
  orgHeaderLines: [string, string, string];
  chairperson: string; // jméno vedoucího komise
  allowException2CDefault: boolean;
  activeDiscipline: DisciplineId;
  createdAt: string;
  updatedAt: string;
  lastBackupAt?: string;
}

export interface Participant {
  id: string;
  sessionId: string;
  order: number; // 1..N sequence order
  startNumber: number | null; // Bib/vest number assigned after attendance check-in (editable)
  attendance: AttendanceStatus; // 'pending' | 'present' | 'absent'

  // Personal and administrative fields
  rank: string; // hodn. (empty for applicants)
  titleBefore: string; // titul (e.g., "Mgr.", "Bc.", "")
  lastName: string; // prijmeni (required)
  firstName: string; // jmeno (required)
  serviceId: string; // OEC (empty for applicants)
  birthDateRaw: string; // dat_nar verbatim for certificate, e.g. "1.1.2000"
  gender: Gender; // 'M' | 'F'
  genderSource: 'auto' | 'manual';
  genderUncertain?: boolean;

  // Group & 2C exception
  group: GroupCode;
  allowException2C?: boolean; // Optional per-person override for group '2'
  note: string;

  // Raw integer performances
  performances: Performances;
  updatedAt: string;
}

export interface AppSettings {
  id: 'default';
  orgHeaderLines: [string, string, string];
  location: string;
  chairperson: string;
  printTotalInHeader: boolean;
  allowException2CDefault: boolean;
  /** Výchozí příjemce e-mailového exportu (zadává uživatel v aplikaci, v repozitáři se nikdy nevyskytuje). */
  emailDefaultRecipient?: string;
  /** Volitelní další příjemci e-mailového exportu. */
  emailAdditionalRecipients?: string[];
  /** Vlastní Google OAuth Client ID pro volitelný online koncept v Gmailu (není tajný, ale není ani v repozitáři). */
  googleClientId?: string;
}

export interface EmailSettingsBackup {
  defaultRecipient: string;
  additionalRecipients: string[];
  googleClientId: string;
}

export type CertificateTemplateMime = 'application/pdf' | 'image/png' | 'image/jpeg';

export const CERTIFICATE_TEMPLATE_ID = 'certificateTemplate' as const;

/** Uživatelem nahraná podkladová šablona osvědčení (jen v IndexedDB zařízení, nikdy ne v repozitáři). */
export interface CertificateTemplateAsset {
  id: typeof CERTIFICATE_TEMPLATE_ID;
  fileName: string;
  mimeType: CertificateTemplateMime;
  data: Uint8Array;
  size: number;
  uploadedAt: string;
}

export interface CertificateTemplateBackup {
  fileName: string;
  mimeType: CertificateTemplateMime;
  dataBase64: string;
  uploadedAt: string;
}

export interface DisciplineConfig {
  id: string;
  code: string;
  label: string;
  shortLabel: string;
  unitLabel: string;
  unit: 'tenths_s' | 'reps' | 'seconds';
  direction: 'lower_better' | 'higher_better';
  active: boolean;
  thresholds: (number | null)[];
  above20: {
    baseValue: number;
    step: number;
    pointsPerStep: number;
  };
}

export interface GroupConfig {
  label: string;
  requiredTests: DisciplineId[];
  minPerTest: number | null;
  minTotal: number;
}

export interface ScoringConfig {
  version: string;
  regulation: string;
  validityMonthsApplicant: number;
  disciplines: Record<string, DisciplineConfig>;
  groups: Record<GroupCode, GroupConfig>;
}

export type EvaluationStatus = 'passed' | 'failed' | 'incomplete';

export interface DisciplineScoreDetail {
  disciplineId: DisciplineId;
  required: boolean;
  recorded: boolean;
  status: PerformanceStatus | 'missing';
  points: number | null;
  meetsMinPerTest: boolean;
  formattedPerformance: string;
}

export interface EvaluationResult {
  status: EvaluationStatus;
  passed: boolean;
  passedVia2C: boolean;
  effectiveAllow2C: boolean;
  /** Group code to print on certificate: '2', '2C', '3', or '4' */
  certificateGroup: GroupCode;
  /** Czech verdict string: 'Splnil' | 'Splnila' | 'Nesplnil' | 'Nesplnila' | 'Rozpracováno' */
  verdictLabel: string;
  /** Exact word for certificate sentence when complete */
  certificateVerdict: 'Splnil' | 'Splnila' | 'Nesplnil' | 'Nesplnila' | null;
  totalPoints: number;
  missingTests: DisciplineId[];
  belowMinTests: DisciplineId[];
  disciplines: Record<DisciplineId, DisciplineScoreDetail>;
  /** Empty string when failed/incomplete; formatted Czech date (e.g. "1. 6. 2028") when passed */
  validityDateFormatted: string;
  validityDateIso: string | null;
  /** Short failure reason for UI/table tooltips */
  reason: string;
}
