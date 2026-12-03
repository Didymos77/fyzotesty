import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, type PDFFont, type PDFPage, rgb } from 'pdf-lib';
import { evaluateParticipant } from '../engine/scoring';
import type { Participant, TestSession } from '../types/models';
import { formatCzechDate, formatFullName } from '../utils/format';
import { loadPdfFonts, type PdfFontBundle } from './pdf-fonts';

// A4 Landscape in PDF points (297 × 210 mm)
const PAGE_W = 841.89;
const PAGE_H = 595.28;
const MARGIN_X = 28;
const MARGIN_TOP = 32;
const MARGIN_BOTTOM = 36;

interface ColumnDef {
  header: string;
  width: number;
  align: 'left' | 'center' | 'right';
}

const COLUMNS: ColumnDef[] = [
  { header: 'St. č.', width: 32, align: 'center' },
  { header: 'Příjmení, jméno', width: 146, align: 'left' },
  { header: 'Dat. nar.', width: 62, align: 'center' },
  { header: 'Sk.', width: 30, align: 'center' },
  { header: 'čl. běh [s]', width: 52, align: 'right' },
  { header: 'Čl. b', width: 32, align: 'right' },
  { header: 'Kliky', width: 42, align: 'right' },
  { header: 'Kl. b', width: 32, align: 'right' },
  { header: 'CMT', width: 40, align: 'right' },
  { header: 'CMT b', width: 34, align: 'right' },
  { header: 'Běh 1 km', width: 52, align: 'right' },
  { header: 'Běh b', width: 34, align: 'right' },
  { header: 'Celkem', width: 42, align: 'right' },
  { header: 'Hodnocení', width: 68, align: 'center' },
  { header: 'Platnost do', width: 64, align: 'center' },
];
// Total width = 762 pt <= (841.89 - 56 = 785.89 pt)

function fitText(text: string, font: PDFFont, size: number, maxWidth: number): string {
  if (!text) return '';
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && font.widthOfTextAtSize(`${clipped}…`, size) > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

export async function generateSummaryPdf(
  participants: Participant[],
  session: TestSession,
  fontsOverride?: PdfFontBundle,
): Promise<Uint8Array> {
  const fonts = fontsOverride ?? (await loadPdfFonts());
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const regular = await pdfDoc.embedFont(fonts.sansRegular, { subset: true });
  const bold = await pdfDoc.embedFont(fonts.sansBold, { subset: true });

  pdfDoc.setTitle(`Souhrnná výsledková listina – ${session.title}`);
  pdfDoc.setCreator('Fyzotesty PČR Offline PWA');

  const evaluations = participants.map((p) => ({
    participant: p,
    eval: evaluateParticipant(p, session),
  }));

  const passedCount = evaluations.filter((e) => e.eval.status === 'passed').length;
  const passed2CCount = evaluations.filter((e) => e.eval.passedVia2C).length;
  const failedCount = evaluations.filter((e) => e.eval.status === 'failed').length;
  const incompleteCount = evaluations.filter((e) => e.eval.status === 'incomplete').length;

  const totalTableW = COLUMNS.reduce((acc, c) => acc + c.width, 0);
  const startX = MARGIN_X + (PAGE_W - 2 * MARGIN_X - totalTableW) / 2;

  const headerBg = rgb(0.06, 0.16, 0.29);
  const zebraBg = rgb(0.96, 0.97, 0.99);
  const borderCol = rgb(0.8, 0.83, 0.88);
  const textDark = rgb(0.1, 0.12, 0.16);
  const textMuted = rgb(0.45, 0.49, 0.55);
  const passGreen = rgb(0.06, 0.46, 0.24);
  const failRed = rgb(0.75, 0.12, 0.15);
  const badge2CBlue = rgb(0.1, 0.34, 0.72);

  const rowH = 20;
  const headerRowH = 22;

  const drawPageHeader = (page: PDFPage, pageNum: number, totalPages: number): number => {
    let y = PAGE_H - MARGIN_TOP;
    page.drawText(session.orgHeaderLines.filter(Boolean).join(' – '), {
      x: startX,
      y,
      size: 8.5,
      font: regular,
      color: textMuted,
    });
    const pageLabel = `Strana ${pageNum} / ${totalPages}`;
    const pageLabelW = regular.widthOfTextAtSize(pageLabel, 8.5);
    page.drawText(pageLabel, {
      x: startX + totalTableW - pageLabelW,
      y,
      size: 8.5,
      font: regular,
      color: textMuted,
    });

    y -= 16;
    page.drawText(`Souhrnná výsledková listina – ${session.title}`, {
      x: startX,
      y,
      size: 13,
      font: bold,
      color: textDark,
    });

    y -= 14;
    const statsText = `Datum testu: ${formatCzechDate(session.testDate)}   |   Místo: ${session.location}   |   Celkem: ${participants.length}   |   Splnilo: ${passedCount}${passed2CCount > 0 ? ` (z toho 2C: ${passed2CCount})` : ''}   |   Nesplnilo: ${failedCount}${incompleteCount > 0 ? `   |   Rozpracováno: ${incompleteCount}` : ''}`;
    page.drawText(statsText, {
      x: startX,
      y,
      size: 8.5,
      font: regular,
      color: textDark,
    });

    y -= 12;
    // Draw table header bar
    page.drawRectangle({
      x: startX,
      y: y - headerRowH,
      width: totalTableW,
      height: headerRowH,
      color: headerBg,
    });

    let colX = startX;
    for (const col of COLUMNS) {
      const label = fitText(col.header, bold, 8, col.width - 6);
      const lw = bold.widthOfTextAtSize(label, 8);
      let tx = colX + 4;
      if (col.align === 'center') tx = colX + (col.width - lw) / 2;
      else if (col.align === 'right') tx = colX + col.width - lw - 4;
      page.drawText(label, {
        x: tx,
        y: y - 14.5,
        size: 8,
        font: bold,
        color: rgb(1, 1, 1),
      });
      colX += col.width;
    }

    return y - headerRowH;
  };

  // Paginate rows
  const firstPageTopTableY = PAGE_H - MARGIN_TOP - 16 - 14 - 12 - headerRowH;
  const usableHeight = firstPageTopTableY - (MARGIN_BOTTOM + 44);
  const rowsPerPage = Math.max(1, Math.floor(usableHeight / rowH));
  const totalPages = Math.max(1, Math.ceil(evaluations.length / rowsPerPage));

  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    const page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    let y = drawPageHeader(page, pIdx + 1, totalPages);

    const slice = evaluations.slice(pIdx * rowsPerPage, (pIdx + 1) * rowsPerPage);

    slice.forEach((item, idx) => {
      const { participant: p, eval: ev } = item;
      const rowBottom = y - rowH;

      if (idx % 2 === 1) {
        page.drawRectangle({
          x: startX,
          y: rowBottom,
          width: totalTableW,
          height: rowH,
          color: zebraBg,
        });
      }

      page.drawLine({
        start: { x: startX, y: rowBottom },
        end: { x: startX + totalTableW, y: rowBottom },
        thickness: 0.4,
        color: borderCol,
      });

      const d1 = ev.disciplines.test_1;
      const d3 = ev.disciplines.test_3;
      const d4 = ev.disciplines.test_4;
      const d5 = ev.disciplines.test_5;

      const skLabel = ev.passedVia2C ? '2C*' : ev.certificateGroup;

      const cells: { text: string; color?: ReturnType<typeof rgb>; isBold?: boolean }[] = [
        { text: p.startNumber !== null ? String(p.startNumber) : String(p.order), isBold: true },
        { text: formatFullName(p.titleBefore, p.lastName, p.firstName) },
        { text: p.birthDateRaw },
        { text: skLabel, color: ev.passedVia2C ? badge2CBlue : textDark, isBold: ev.passedVia2C },
        { text: d1.recorded ? d1.formattedPerformance : '—' },
        {
          text: d1.points !== null ? String(d1.points) : '—',
          color: d1.recorded && !d1.meetsMinPerTest ? failRed : textDark,
          isBold: d1.recorded && !d1.meetsMinPerTest,
        },
        { text: !d3.required ? 'nekoná' : d3.recorded ? d3.formattedPerformance : '—', color: !d3.required ? textMuted : textDark },
        {
          text: !d3.required ? '—' : d3.points !== null ? String(d3.points) : '—',
          color: !d3.required ? textMuted : d3.recorded && !d3.meetsMinPerTest ? failRed : textDark,
          isBold: d3.required && d3.recorded && !d3.meetsMinPerTest,
        },
        { text: d4.recorded ? d4.formattedPerformance : '—' },
        {
          text: d4.points !== null ? String(d4.points) : '—',
          color: d4.recorded && !d4.meetsMinPerTest ? failRed : textDark,
          isBold: d4.recorded && !d4.meetsMinPerTest,
        },
        { text: d5.recorded ? d5.formattedPerformance : '—' },
        {
          text: d5.points !== null ? String(d5.points) : '—',
          color: d5.recorded && !d5.meetsMinPerTest ? failRed : textDark,
          isBold: d5.recorded && !d5.meetsMinPerTest,
        },
        { text: String(ev.totalPoints), isBold: true },
        {
          text: ev.verdictLabel,
          color: ev.status === 'passed' ? passGreen : ev.status === 'failed' ? failRed : textMuted,
          isBold: true,
        },
        { text: ev.validityDateFormatted || '' },
      ];

      let colX = startX;
      cells.forEach((cell, cIdx) => {
        const col = COLUMNS[cIdx];
        const font = cell.isBold ? bold : regular;
        const size = 8;
        const fitted = fitText(cell.text, font, size, col.width - 6);
        const tw = font.widthOfTextAtSize(fitted, size);
        let tx = colX + 4;
        if (col.align === 'center') tx = colX + (col.width - tw) / 2;
        else if (col.align === 'right') tx = colX + col.width - tw - 4;

        page.drawText(fitted, {
          x: tx,
          y: rowBottom + 6.5,
          size,
          font,
          color: cell.color ?? textDark,
        });
        colX += col.width;
      });

      y = rowBottom;
    });

    // Footer on last page: chairperson signature line + 2C note
    const footY = MARGIN_BOTTOM + 6;
    if (passed2CCount > 0) {
      page.drawText('* 2C = splněno na výjimku podskupiny 2C (součet ≥ 25 bodů)', {
        x: startX,
        y: footY + 14,
        size: 7.5,
        font: regular,
        color: textMuted,
      });
    }
    page.drawText(`Vedoucí komise: ${session.chairperson}`, {
      x: startX,
      y: footY,
      size: 8.5,
      font: regular,
      color: textDark,
    });
    const signLabel = 'Podpis: .................................................';
    const signW = regular.widthOfTextAtSize(signLabel, 8.5);
    page.drawText(signLabel, {
      x: startX + totalTableW - signW,
      y: footY,
      size: 8.5,
      font: regular,
      color: textDark,
    });
  }

  return pdfDoc.save();
}
