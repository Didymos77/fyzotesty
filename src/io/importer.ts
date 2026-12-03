import * as XLSX from 'xlsx';
import { detectGender } from '../engine/gender';
import {
  parseLegacyRunMss,
  parseRepsInput,
  parseRunInput,
  parseShuttleInput,
} from '../engine/scoring';
import type { Gender, GroupCode, Participant, Performances } from '../types/models';
import { createUuid } from '../utils/format';

export type CanonicalColumn =
  | 'order'
  | 'startNumber'
  | 'rank'
  | 'titleBefore'
  | 'lastName'
  | 'firstName'
  | 'serviceId'
  | 'birthDateRaw'
  | 'group'
  | 'gender'
  | 'test_1'
  | 'test_3'
  | 'test_4'
  | 'test_5'
  | 'testDate'
  | 'note';

export interface ImportedRowPreview {
  rowNumber: number;
  rank: string;
  titleBefore: string;
  lastName: string;
  firstName: string;
  serviceId: string;
  birthDateRaw: string;
  group: GroupCode;
  groupWasMissing: boolean;
  gender: Gender;
  genderSource: 'auto' | 'manual';
  genderUncertain: boolean;
  startNumber: number | null;
  note: string;
  performances: Performances;
  legacyRunRaw?: string;
  legacyRunConvertedSec?: number;
  warnings: string[];
}

export interface ImportParseResult {
  headers: string[];
  mapping: Partial<Record<CanonicalColumn, number>>;
  rows: ImportedRowPreview[];
  detectedTestDateIso: string | null;
  hasLegacyRunFormat: boolean;
  hasAnyPerformances: boolean;
  encodingUsed: string;
}

function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_]+/g, ' ')
    .trim();
}

const HEADER_ALIASES: Record<CanonicalColumn, string[]> = {
  order: ['c', 'c.', 'por', 'poradi', 'no', 'nr'],
  startNumber: ['startovni cislo', 'start cislo', 'cislo', 'vesta', 'bib', 'start_c', 'st c'],
  rank: ['hodn', 'hodnost', 'hodnostni oznaceni'],
  titleBefore: ['titul', 'titul pred', 'titul pred jmenem'],
  lastName: ['prijmeni', 'surname', 'last name', 'lastname'],
  firstName: ['jmeno', 'krestni jmeno', 'first name', 'firstname', 'name'],
  serviceId: ['oec', 'sluzebni prukaz', 'cislo sluzebniho prukazu', 'evidencni cislo'],
  birthDateRaw: ['dat_nar', 'dat nar', 'datum narozeni', 'narozeni', 'narozen', 'birth date'],
  group: ['sk_tp', 'sk tp', 'skupina', 'skupina fyz zpusobilosti', 'sk'],
  gender: ['pohlavi', 'rod', 'm z', 'gender'],
  test_1: ['cl_v', 'cl v', 'clunek', 'clunkovy beh', 'cl beh', 'cl beh s', 'test 1', 'clunek s'],
  test_3: ['kl_v', 'kl v', 'kliky', 'klik', 'test 3', 'kliky poc'],
  test_4: ['cmt_v', 'cmt v', 'cmt', 'celomotoricky test', 'test 4', 'cmt poc'],
  test_5: ['beh_v', 'beh v', 'beh', 'beh 1000', 'beh 1000 m', 'beh 1000m', 'test 5', 'beh 1 km'],
  testDate: ['dat_test', 'dat test', 'datum testu', 'datum konani testu'],
  note: ['poznamka', 'note', 'pozn'],
};

export function detectColumnMapping(headers: string[]): Partial<Record<CanonicalColumn, number>> {
  const mapping: Partial<Record<CanonicalColumn, number>> = {};
  const normalized = headers.map(normalizeHeader);

  (Object.keys(HEADER_ALIASES) as CanonicalColumn[]).forEach((canonical) => {
    const aliases = HEADER_ALIASES[canonical];
    for (let colIdx = 0; colIdx < normalized.length; colIdx++) {
      const cell = normalized[colIdx];
      if (!cell) continue;
      // Ignore calculated point columns (*_b, body, celkem, klas, platnost)
      if (cell.endsWith('_b') || cell.endsWith(' b') || cell.includes('body')) continue;
      if (aliases.includes(cell)) {
        mapping[canonical] = colIdx;
        break;
      }
    }
  });

  return mapping;
}

function parseGroupValue(raw: unknown): GroupCode | null {
  const s = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (s === '2' || s === '2.' || s === '2.SKUPINA') return '2';
  if (s === '2C' || s === '2-C') return '2C';
  if (s === '3' || s === '3.' || s === '3.SKUPINA') return '3';
  if (s === '4' || s === '4.' || s === '4.SKUPINA') return '4';
  return null;
}

function parseGenderValue(raw: unknown): Gender | null {
  const s = normalizeHeader(raw);
  if (!s) return null;
  if (s === 'z' || s === 'f' || s === 'zena' || s === 'female' || s === 'splnila' || s === 'nesplnila') {
    return 'F';
  }
  if (s === 'm' || s === 'muz' || s === 'male' || s === 'splnil' || s === 'nesplnil') {
    return 'M';
  }
  return null;
}

function formatBirthDateCell(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getDate()}.${raw.getMonth() + 1}.${raw.getFullYear()}`;
  }
  if (typeof raw === 'number' && raw > 1000 && raw < 80000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.d}.${parsed.m}.${parsed.y}`;
    }
  }
  return String(raw).trim();
}

function parseTestDateIso(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = String(raw.getFullYear()).padStart(4, '0');
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number' && raw > 20000 && raw < 90000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed) {
      return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(raw).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const czMatch = str.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
  if (czMatch) {
    return `${czMatch[3]}-${czMatch[2].padStart(2, '0')}-${czMatch[1].padStart(2, '0')}`;
  }
  return null;
}

function decodeCsvBuffer(buffer: ArrayBuffer): { text: string; encoding: string } {
  const bytes = new Uint8Array(buffer);
  // Strip UTF-8 BOM if present
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return {
      text: new TextDecoder('utf-8').decode(bytes.subarray(3)),
      encoding: 'UTF-8 (BOM)',
    };
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text, encoding: 'UTF-8' };
  } catch {
    try {
      const text = new TextDecoder('windows-1250').decode(bytes);
      return { text, encoding: 'Windows-1250' };
    } catch {
      return { text: new TextDecoder('utf-8').decode(bytes), encoding: 'UTF-8' };
    }
  }
}

export function detectDelimiter(text: string): string {
  const firstLines = text.split(/\r?\n/).slice(0, 5).join('\n');
  const counts: Record<string, number> = {
    ';': (firstLines.match(/;/g) || []).length,
    '\t': (firstLines.match(/\t/g) || []).length,
    ',': (firstLines.match(/,/g) || []).length,
  };
  let best = ';';
  let max = -1;
  for (const [delim, count] of Object.entries(counts)) {
    if (count > max) {
      max = count;
      best = delim;
    }
  }
  return max > 0 ? best : ';';
}

export function parseDelimitedText(text: string, delimiter?: string): string[][] {
  const delim = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function parseRawMatrix(
  matrix: unknown[][],
  defaultGroup: GroupCode = '2',
  includePerformances = true,
  encodingUsed = 'XLSX',
): ImportParseResult {
  if (matrix.length === 0) {
    return {
      headers: [],
      mapping: {},
      rows: [],
      detectedTestDateIso: null,
      hasLegacyRunFormat: false,
      hasAnyPerformances: false,
      encodingUsed,
    };
  }

  // Find header row (first non-empty row, or row containing prijmeni/jmeno)
  let headerRowIdx = 0;
  for (let r = 0; r < Math.min(5, matrix.length); r++) {
    const candidate = (matrix[r] || []).map((c) => String(c ?? ''));
    const map = detectColumnMapping(candidate);
    if (map.lastName !== undefined || map.firstName !== undefined) {
      headerRowIdx = r;
      break;
    }
  }

  const headers = (matrix[headerRowIdx] || []).map((c) => String(c ?? '').trim());
  const mapping = detectColumnMapping(headers);
  const rows: ImportedRowPreview[] = [];
  let detectedTestDateIso: string | null = null;
  let hasLegacyRunFormat = false;
  let hasAnyPerformances = false;

  const getCell = (row: unknown[], key: CanonicalColumn): unknown => {
    const idx = mapping[key];
    return idx !== undefined ? row[idx] : '';
  };

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rawRow = matrix[r] || [];
    const lastName = String(getCell(rawRow, 'lastName') ?? '').trim();
    const firstName = String(getCell(rawRow, 'firstName') ?? '').trim();

    // Skip empty trailing rows
    if (!lastName && !firstName) continue;

    const warnings: string[] = [];
    const rank = String(getCell(rawRow, 'rank') ?? '').trim();
    const titleBefore = String(getCell(rawRow, 'titleBefore') ?? '').trim();
    const serviceId = String(getCell(rawRow, 'serviceId') ?? '').trim();
    const birthDateRaw = formatBirthDateCell(getCell(rawRow, 'birthDateRaw'));
    const note = String(getCell(rawRow, 'note') ?? '').trim();

    if (!birthDateRaw) {
      warnings.push('Chybí datum narození');
    }

    const parsedGroup = parseGroupValue(getCell(rawRow, 'group'));
    const groupWasMissing = parsedGroup === null;
    const group: GroupCode = parsedGroup ?? defaultGroup;

    const explicitGender = parseGenderValue(getCell(rawRow, 'gender'));
    const detected = detectGender(firstName, lastName);
    const gender: Gender = explicitGender ?? detected.gender;
    const genderSource: 'auto' | 'manual' = explicitGender ? 'manual' : 'auto';
    const genderUncertain = explicitGender ? false : detected.uncertain;

    const rawStart = getCell(rawRow, 'startNumber');
    let startNumber: number | null = null;
    if (rawStart !== '' && rawStart !== null && rawStart !== undefined) {
      const n = Number(String(rawStart).trim());
      if (Number.isInteger(n) && n > 0) {
        startNumber = n;
      }
    }

    const rowTestDate = parseTestDateIso(getCell(rawRow, 'testDate'));
    if (rowTestDate && !detectedTestDateIso) {
      detectedTestDateIso = rowTestDate;
    }

    const performances: Performances = {};
    let legacyRunRaw: string | undefined;
    let legacyRunConvertedSec: number | undefined;

    if (includePerformances) {
      // Test 1: Shuttle run
      const rawT1 = getCell(rawRow, 'test_1');
      if (rawT1 !== '' && rawT1 !== null && rawT1 !== undefined) {
        const strT1 = String(rawT1).trim();
        if (strT1.toUpperCase() === 'DNS' || strT1.toUpperCase() === 'DNF') {
          performances.test_1 = { tenthsSec: 0, status: 'dns_dnf' };
          hasAnyPerformances = true;
        } else {
          const numT1 = typeof rawT1 === 'number' ? Math.round(rawT1 * 10) : parseShuttleInput(strT1);
          if (numT1 !== null && numT1 > 0) {
            performances.test_1 = { tenthsSec: numT1, status: 'ok' };
            hasAnyPerformances = true;
          }
        }
      }

      // Test 3: Push-ups (only import if value is present; engine ignores for groups 3 & 4)
      const rawT3 = getCell(rawRow, 'test_3');
      if (rawT3 !== '' && rawT3 !== null && rawT3 !== undefined) {
        const strT3 = String(rawT3).trim();
        if (strT3.toUpperCase() === 'DNS' || strT3.toUpperCase() === 'DNF') {
          performances.test_3 = { reps: 0, status: 'dns_dnf' };
          hasAnyPerformances = true;
        } else {
          const reps = parseRepsInput(strT3);
          if (reps !== null) {
            performances.test_3 = { reps, status: 'ok' };
            hasAnyPerformances = true;
          }
        }
      }

      // Test 4: CMT
      const rawT4 = getCell(rawRow, 'test_4');
      if (rawT4 !== '' && rawT4 !== null && rawT4 !== undefined) {
        const strT4 = String(rawT4).trim();
        if (strT4.toUpperCase() === 'DNS' || strT4.toUpperCase() === 'DNF') {
          performances.test_4 = { reps: 0, status: 'dns_dnf' };
          hasAnyPerformances = true;
        } else {
          const reps = parseRepsInput(strT4);
          if (reps !== null) {
            performances.test_4 = { reps, status: 'ok' };
            hasAnyPerformances = true;
          }
        }
      }

      // Test 5: 1000m run (supports M:SS and legacy Excel M.SS like 3.59, 4.1, 5)
      const rawT5 = getCell(rawRow, 'test_5');
      if (rawT5 !== '' && rawT5 !== null && rawT5 !== undefined) {
        const strT5 = String(rawT5).trim();
        if (strT5.toUpperCase() === 'DNS' || strT5.toUpperCase() === 'DNF') {
          performances.test_5 = { totalSec: 0, status: 'dns_dnf' };
          hasAnyPerformances = true;
        } else if (strT5.includes(':')) {
          const sec = parseRunInput(strT5);
          if (sec !== null) {
            performances.test_5 = { totalSec: sec, status: 'ok' };
            hasAnyPerformances = true;
          }
        } else {
          const legacySec = parseLegacyRunMss(typeof rawT5 === 'number' ? rawT5 : strT5);
          if (legacySec !== null) {
            performances.test_5 = { totalSec: legacySec, status: 'ok' };
            legacyRunRaw = strT5;
            legacyRunConvertedSec = legacySec;
            hasLegacyRunFormat = true;
            hasAnyPerformances = true;
          }
        }
      }
    }

    rows.push({
      rowNumber: r + 1,
      rank,
      titleBefore,
      lastName,
      firstName,
      serviceId,
      birthDateRaw,
      group,
      groupWasMissing,
      gender,
      genderSource,
      genderUncertain,
      startNumber,
      note,
      performances,
      legacyRunRaw,
      legacyRunConvertedSec,
      warnings,
    });
  }

  return {
    headers,
    mapping,
    rows,
    detectedTestDateIso,
    hasLegacyRunFormat,
    hasAnyPerformances,
    encodingUsed,
  };
}

export function parseFileBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  defaultGroup: GroupCode = '2',
  includePerformances = true,
): ImportParseResult {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const { text, encoding } = decodeCsvBuffer(buffer);
    const matrix = parseDelimitedText(text);
    return parseRawMatrix(matrix, defaultGroup, includePerformances, encoding);
  }

  // Dates stay Excel serial numbers (timezone independent) and are decoded via SSF.parse_date_code.
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: '',
  });
  return parseRawMatrix(matrix, defaultGroup, includePerformances, 'XLSX');
}

export function parseClipboardText(
  text: string,
  defaultGroup: GroupCode = '2',
  includePerformances = true,
): ImportParseResult {
  const matrix = parseDelimitedText(text);
  return parseRawMatrix(matrix, defaultGroup, includePerformances, 'Schránka');
}

export function previewRowsToParticipants(
  rows: ImportedRowPreview[],
  sessionId: string,
  startingOrder: number,
  importPerformances: boolean,
): Participant[] {
  const now = new Date().toISOString();
  return rows.map((row, idx) => ({
    id: createUuid(),
    sessionId,
    order: startingOrder + idx,
    startNumber: row.startNumber,
    attendance: 'pending',
    rank: row.rank,
    titleBefore: row.titleBefore,
    lastName: row.lastName,
    firstName: row.firstName,
    serviceId: row.serviceId,
    birthDateRaw: row.birthDateRaw,
    gender: row.gender,
    genderSource: row.genderSource,
    genderUncertain: row.genderUncertain,
    group: row.group,
    note: row.note,
    performances: importPerformances ? row.performances : {},
    updatedAt: now,
  }));
}
