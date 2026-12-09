import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { unzipSync } from 'fflate';
import * as XLSX from 'xlsx';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Participant, TestSession } from '../types/models';
import {
  generateBasicExportPdfs,
  generateCompleteSessionZip,
  generateSummaryCsv,
  generateSummaryXlsx,
} from './exporter';
import { parseFileBuffer } from './importer';
import { base64ToBytes, buildTemplateAsset, templateFromBackup, templateToBackup } from './certificate-template';
import { generateCertificatesPdf } from './pdf-certificate';
import { setCustomFontLoader } from './pdf-fonts';
import { generateSummaryPdf } from './pdf-summary';
import {
  generateEmptyHrTemplateCsv,
  generateEmptyHrTemplateXlsx,
  generateSampleHrTemplateCsv,
  generateSampleHrTemplateXlsx,
} from './templates';

const FONTS_DIR = resolve(process.cwd(), 'public/fonts');

beforeAll(() => {
  setCustomFontLoader(async () => ({
    serifRegular: new Uint8Array(readFileSync(resolve(FONTS_DIR, 'LiberationSerif-Regular.ttf'))),
    serifBold: new Uint8Array(readFileSync(resolve(FONTS_DIR, 'LiberationSerif-Bold.ttf'))),
    sansRegular: new Uint8Array(readFileSync(resolve(FONTS_DIR, 'LiberationSans-Regular.ttf'))),
    sansBold: new Uint8Array(readFileSync(resolve(FONTS_DIR, 'LiberationSans-Bold.ttf'))),
  }));
});

const testSession: TestSession = {
  id: 'sess-1',
  title: 'Prověrky uchazečů 1. 12. 2026',
  testDate: '2026-12-01',
  location: 'Testově',
  orgHeaderLines: ['Ukázkový útvar', 'Nadřízený útvar (ukázka)', 'Ukázkové město'],
  chairperson: 'Mgr. Jan Vzorový',
  allowException2CDefault: false,
  activeDiscipline: 'test_1',
  createdAt: '2026-12-01T07:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
};

describe('Importer with HR templates (fictional sample data only)', () => {
  it('round-trips HR sample XLSX & CSV templates cleanly through importer', () => {
    const sampleXlsx = generateSampleHrTemplateXlsx();
    const parsedXlsx = parseFileBuffer(new Uint8Array(sampleXlsx).buffer, 'vzor.xlsx');
    expect(parsedXlsx.rows).toHaveLength(5);
    expect(parsedXlsx.rows[0].lastName).toBe('Novák');
    expect(parsedXlsx.rows[1].gender).toBe('F');

    const sampleCsv = generateSampleHrTemplateCsv();
    const parsedCsv = parseFileBuffer(new Uint8Array(sampleCsv).buffer, 'vzor.csv');
    expect(parsedCsv.rows).toHaveLength(5);
    expect(parsedCsv.rows[3].lastName).toBe('Černá');
    expect(parsedCsv.rows[3].group).toBe('3');

    const emptyXlsx = generateEmptyHrTemplateXlsx();
    const emptyCsv = generateEmptyHrTemplateCsv();
    expect(emptyXlsx.byteLength).toBeGreaterThan(1000);
    expect(new TextDecoder('utf-8').decode(emptyCsv)).toContain('datum narození');
  });
});

describe('Importer Excel native date cells (timezone safe)', () => {
  const excelSerial = (y: number, m: number, d: number) =>
    Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000);

  const buildXlsx = (rows: unknown[][]): ArrayBuffer => {
    const ws: XLSX.WorkSheet = {};
    rows.forEach((row, r) => {
      row.forEach((value, c) => {
        const ref = XLSX.utils.encode_cell({ r, c });
        if (typeof value === 'number') {
          ws[ref] = { t: 'n', v: value, z: 'dd.mm.yyyy' };
        } else {
          ws[ref] = { t: 's', v: String(value) };
        }
      });
    });
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: rows[0].length - 1 } });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'List1');
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    return out;
  };

  const originalTz = process.env.TZ;
  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  for (const tz of ['Europe/Prague', 'UTC', 'America/New_York']) {
    it(`keeps native Excel birth and test dates unchanged in ${tz}`, () => {
      process.env.TZ = tz;
      const buffer = buildXlsx([
        ['příjmení', 'jméno', 'datum narození', 'skupina', 'dat_test'],
        ['Testová', 'Eva', excelSerial(2000, 1, 15), '2', excelSerial(2026, 12, 1)],
        ['Vzorový', 'Jan', excelSerial(1965, 7, 1), '3', excelSerial(2026, 12, 1)],
      ]);
      const parsed = parseFileBuffer(buffer, 'datumy.xlsx');
      expect(parsed.rows).toHaveLength(2);
      expect(parsed.rows[0].birthDateRaw).toBe('15.1.2000');
      expect(parsed.rows[1].birthDateRaw).toBe('1.7.1965');
      expect(parsed.detectedTestDateIso).toBe('2026-12-01');
    });
  }
});

describe('Offline PDF, XLSX, CSV, and ZIP generation with full Czech diacritics', () => {
  const sampleParticipants: Participant[] = [
    {
      id: 'p-1',
      sessionId: testSession.id,
      order: 1,
      startNumber: 1,
      attendance: 'present',
      rank: '',
      titleBefore: 'Mgr.',
      lastName: 'Vzorová',
      firstName: 'Úrsula',
      serviceId: '',
      birthDateRaw: '1.1.2000',
      gender: 'M',
      genderSource: 'manual',
      group: '2',
      note: '',
      performances: {
        test_1: { tenthsSec: 105, status: 'ok' },
        test_3: { reps: 41, status: 'ok' },
        test_4: { reps: 40, status: 'ok' },
        test_5: { totalSec: 239, status: 'ok' },
      },
      updatedAt: '2026-12-01T08:00:00.000Z',
    },
    {
      id: 'p-2',
      sessionId: testSession.id,
      order: 2,
      startNumber: 2,
      attendance: 'present',
      rank: '',
      titleBefore: '',
      lastName: 'Příkladná',
      firstName: 'Žofie',
      serviceId: '',
      birthDateRaw: '2.2.1990',
      gender: 'F',
      genderSource: 'auto',
      group: '2',
      note: 'poznámka ěščřžýáíéůú',
      performances: {
        test_1: { tenthsSec: 124, status: 'ok' },
        test_3: { reps: 18, status: 'ok' },
        test_4: { reps: 32, status: 'ok' },
        test_5: { totalSec: 318, status: 'ok' },
      },
      updatedAt: '2026-12-01T08:00:00.000Z',
    },
  ];

  it('generates multi-page certificate PDF and summary landscape PDF with embedded Liberation fonts', async () => {
    const certBytes = await generateCertificatesPdf(sampleParticipants, testSession, {
      printTotalInHeader: true,
    });
    const certDoc = await PDFDocument.load(certBytes);
    expect(certDoc.getPageCount()).toBe(2);

    const summaryBytes = await generateSummaryPdf(sampleParticipants, testSession);
    const summaryDoc = await PDFDocument.load(summaryBytes);
    expect(summaryDoc.getPageCount()).toBe(1);
  });

  it('generates summary XLSX, UTF-8 BOM CSV, and complete session ZIP bundle', async () => {
    const xlsxBytes = generateSummaryXlsx(sampleParticipants, testSession);
    expect(xlsxBytes.byteLength).toBeGreaterThan(2000);

    const csvBytes = generateSummaryCsv(sampleParticipants, testSession);
    // Starts with UTF-8 BOM
    expect(csvBytes[0]).toBe(0xef);
    expect(csvBytes[1]).toBe(0xbb);
    expect(csvBytes[2]).toBe(0xbf);
    const csvText = new TextDecoder('utf-8').decode(csvBytes);
    expect(csvText).toContain('Vzorová');
    expect(csvText).toContain('Příkladná');
    expect(csvText).toContain('Splnil');
    expect(csvText).toContain('Nesplnila');
    expect(csvText).toContain('3:59');

    const zipBytes = await generateCompleteSessionZip(sampleParticipants, testSession, true);
    const entries = Object.keys(unzipSync(zipBytes));
    expect(entries).toContain('2026-12-01_osvedceni_hromadne.pdf');
    expect(entries).toContain('2026-12-01_vysledky.xlsx');
    expect(entries).toContain('2026-12-01_vysledky.csv');
    expect(entries).toContain('2026-12-01_vysledky.pdf');
    expect(entries).toContain('zaloha-terminu.json');
    expect(entries.some((e) => e.startsWith('osvedceni_jednotlive/01_Vzorova_'))).toBe(true);
  });

  it('generates Export základ as exactly two PDFs (summary + combined certificates)', async () => {
    const basic = await generateBasicExportPdfs(
      sampleParticipants,
      sampleParticipants,
      testSession,
      true,
    );
    expect(basic.summaryFileName).toBe('2026-12-01_vysledky.pdf');
    expect(basic.certificatesFileName).toBe('2026-12-01_osvedceni_hromadne.pdf');
    expect(basic.summaryPdf[0]).toBe(0x25); // %PDF
    expect(basic.certificatesPdf[0]).toBe(0x25);
    expect(basic.summaryPdf.byteLength).toBeGreaterThan(500);
    expect(basic.certificatesPdf.byteLength).toBeGreaterThan(500);
  });
});

describe('Certificate template (user-uploaded background layer)', () => {
  const participant: Participant = {
    id: 'p-t',
    sessionId: testSession.id,
    order: 1,
    startNumber: 1,
    attendance: 'present',
    rank: '',
    titleBefore: '',
    lastName: 'Vzorová',
    firstName: 'Úrsula',
    serviceId: '',
    birthDateRaw: '1.1.2000',
    gender: 'F',
    genderSource: 'manual',
    group: '2',
    note: '',
    performances: {},
    updatedAt: '2026-12-01T08:00:00.000Z',
  };

  async function makeBlankPdf(): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595.28, 841.89]);
    page.drawRectangle({ x: 40, y: 40, width: 100, height: 40 });
    return doc.save();
  }

  it('accepts PDF/PNG/JPEG by magic bytes and rejects other files', async () => {
    const pdf = await buildTemplateAsset('sablona.pdf', await makeBlankPdf());
    expect(pdf.mimeType).toBe('application/pdf');

    const png = await buildTemplateAsset(
      'x.png',
      base64ToBytes(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      ),
    );
    expect(png.mimeType).toBe('image/png');

    await expect(buildTemplateAsset('x.txt', new TextEncoder().encode('hello world'))).rejects.toThrow();
    await expect(buildTemplateAsset('empty.pdf', new Uint8Array())).rejects.toThrow();

    const blank = await PDFDocument.create();
    blank.addPage([595.28, 841.89]);
    await expect(buildTemplateAsset('blank.pdf', await blank.save())).rejects.toThrow();
  });

  it('fills the uploaded template with Sans values only; draws the full Serif page only without a template', async () => {
    const baseFontNames = async (bytes: Uint8Array) => {
      const doc = await PDFDocument.load(bytes);
      const names: string[] = [];
      for (const [, obj] of doc.context.enumerateIndirectObjects()) {
        if (!(obj instanceof PDFDict)) continue;
        const base = obj.get(PDFName.of('BaseFont'));
        if (base instanceof PDFName) names.push(base.decodeText());
      }
      return names;
    };
    const template = await buildTemplateAsset('sablona.pdf', await makeBlankPdf());

    const filled = await baseFontNames(
      await generateCertificatesPdf([participant, { ...participant, id: 'p-2' }], testSession, {
        printTotalInHeader: true,
        template,
      }),
    );
    expect(filled.some((n) => n.includes('LiberationSans'))).toBe(true);
    expect(filled.some((n) => n.includes('LiberationSerif'))).toBe(false);

    const fallback = await baseFontNames(
      await generateCertificatesPdf([participant], testSession, { printTotalInHeader: true }),
    );
    expect(fallback.some((n) => n.includes('LiberationSerif'))).toBe(true);
  });

  it('renders certificates with and without template and survives JSON backup round-trip', async () => {
    const template = await buildTemplateAsset('sablona.pdf', await makeBlankPdf());

    const withTemplate = await generateCertificatesPdf([participant], testSession, {
      printTotalInHeader: false,
      template,
    });
    const without = await generateCertificatesPdf([participant], testSession, {
      printTotalInHeader: false,
    });
    expect((await PDFDocument.load(withTemplate)).getPageCount()).toBe(1);
    expect((await PDFDocument.load(without)).getPageCount()).toBe(1);

    const restored = await templateFromBackup(JSON.parse(JSON.stringify(templateToBackup(template))));
    expect(restored.mimeType).toBe('application/pdf');
    expect(restored.size).toBe(template.size);

    const zip = await generateCompleteSessionZip([participant], testSession, false, undefined, template);
    const backup = JSON.parse(new TextDecoder().decode(unzipSync(zip)['zaloha-terminu.json']));
    expect(backup.certificateTemplate.mimeType).toBe('application/pdf');
  });
});
