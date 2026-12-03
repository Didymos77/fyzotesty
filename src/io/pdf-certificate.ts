import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, type PDFFont, type PDFPage, rgb } from 'pdf-lib';
import { evaluateParticipant } from '../engine/scoring';
import type {
  CertificateTemplateAsset,
  EvaluationResult,
  Participant,
  TestSession,
} from '../types/models';
import { formatCzechDate, formatTitleAndLastName } from '../utils/format';
import { loadPdfFonts, type PdfFontBundle } from './pdf-fonts';

// A4 Portrait in PDF points (210 × 297 mm)
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

// Margins matching official DOCX (top/left ~30mm = 85pt, right ~20mm = 57pt)
const MARGIN_LEFT = 76;
const MARGIN_RIGHT = 62;
const CONTENT_WIDTH = A4_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;

export interface CertificateRenderOptions {
  printTotalInHeader: boolean;
  fonts?: PdfFontBundle;
  /**
   * Úplný prázdný formulář osvědčení (včetně podpisu a razítka) nahraný uživatelem.
   * Pokud je zadán, aplikace jen doplní hodnoty do jeho polí; bez šablony kreslí celou stránku sama.
   */
  template?: CertificateTemplateAsset | null;
}

type TemplateLayer = (page: PDFPage) => void;

async function prepareTemplateLayer(
  pdfDoc: PDFDocument,
  template: CertificateTemplateAsset | null | undefined,
): Promise<TemplateLayer | null> {
  if (!template) return null;

  const fit = (srcW: number, srcH: number) => {
    const scale = Math.min(A4_WIDTH / srcW, A4_HEIGHT / srcH);
    const width = srcW * scale;
    const height = srcH * scale;
    return { x: (A4_WIDTH - width) / 2, y: (A4_HEIGHT - height) / 2, width, height };
  };

  if (template.mimeType === 'application/pdf') {
    const srcDoc = await PDFDocument.load(template.data);
    const [embedded] = await pdfDoc.embedPdf(srcDoc, [0]);
    const box = fit(embedded.width, embedded.height);
    return (page) => page.drawPage(embedded, box);
  }

  const image =
    template.mimeType === 'image/png'
      ? await pdfDoc.embedPng(template.data)
      : await pdfDoc.embedJpg(template.data);
  const box = fit(image.width, image.height);
  return (page) => page.drawImage(image, box);
}

interface WordToken {
  text: string;
  bold: boolean;
}

function wrapStyledParagraph(
  tokens: WordToken[],
  regularFont: PDFFont,
  boldFont: PDFFont,
  fontSize: number,
  maxWidth: number,
): WordToken[][] {
  const lines: WordToken[][] = [];
  let currentLine: WordToken[] = [];
  let currentWidth = 0;

  for (const token of tokens) {
    const font = token.bold ? boldFont : regularFont;
    const prefix = currentLine.length > 0 ? ' ' : '';
    const tokenWidth = font.widthOfTextAtSize(prefix + token.text, fontSize);

    if (currentLine.length > 0 && currentWidth + tokenWidth > maxWidth) {
      lines.push(currentLine);
      currentLine = [token];
      currentWidth = font.widthOfTextAtSize(token.text, fontSize);
    } else {
      currentLine.push(token);
      currentWidth += tokenWidth;
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }
  return lines;
}

function drawStyledLines(
  page: PDFPage,
  lines: WordToken[][],
  x: number,
  startY: number,
  lineHeight: number,
  regularFont: PDFFont,
  boldFont: PDFFont,
  fontSize: number,
  centered = false,
): number {
  let y = startY;
  const black = rgb(0.06, 0.06, 0.06);

  for (const line of lines) {
    let totalLineWidth = 0;
    const parts: { text: string; font: PDFFont; width: number }[] = [];

    line.forEach((tok, idx) => {
      const font = tok.bold ? boldFont : regularFont;
      const text = idx === 0 ? tok.text : ` ${tok.text}`;
      const width = font.widthOfTextAtSize(text, fontSize);
      parts.push({ text, font, width });
      totalLineWidth += width;
    });

    let cursorX = centered ? MARGIN_LEFT + (CONTENT_WIDTH - totalLineWidth) / 2 : x;
    for (const part of parts) {
      page.drawText(part.text, {
        x: cursorX,
        y,
        size: fontSize,
        font: part.font,
        color: black,
      });
      cursorX += part.width;
    }

    y -= lineHeight;
  }

  return y;
}

function drawCertificatePage(
  page: PDFPage,
  participant: Participant,
  session: TestSession,
  evaluation: EvaluationResult,
  regularFont: PDFFont,
  boldFont: PDFFont,
  printTotalInHeader: boolean,
): void {
  const black = rgb(0.06, 0.06, 0.06);
  const borderGray = rgb(0.25, 0.25, 0.25);
  const faintGray = rgb(0.58, 0.58, 0.58);

  const testDateStr = formatCzechDate(session.testDate);

  // 1) Faint internal total points note in top-right header (matching DOCX header2.xml «celkem»)
  if (printTotalInHeader) {
    const totalText = String(evaluation.totalPoints);
    const totalW = regularFont.widthOfTextAtSize(totalText, 10);
    page.drawText(totalText, {
      x: A4_WIDTH - MARGIN_RIGHT - totalW,
      y: A4_HEIGHT - 44,
      size: 10,
      font: regularFont,
      color: faintGray,
    });
  }

  // 2) Organization 3-line header (top-left)
  let y = A4_HEIGHT - 86;
  const headerFontSize = 11.5;
  for (const line of session.orgHeaderLines) {
    const trimmed = line.trim();
    if (trimmed) {
      page.drawText(trimmed, {
        x: MARGIN_LEFT,
        y,
        size: headerFontSize,
        font: regularFont,
        color: black,
      });
    }
    y -= 16;
  }

  // 3) Place and date (right-aligned)
  y -= 10;
  const locationTrimmed = session.location.trim();
  const placeDateText = locationTrimmed
    ? `V ${locationTrimmed} dne ${testDateStr}`
    : `Dne ${testDateStr}`;
  const placeDateW = regularFont.widthOfTextAtSize(placeDateText, 11.5);
  page.drawText(placeDateText, {
    x: A4_WIDTH - MARGIN_RIGHT - placeDateW,
    y,
    size: 11.5,
    font: regularFont,
    color: black,
  });

  // 4) Main Title: O S V Ě D Č E N Í / o fyzické způsobilosti
  y -= 56;
  const title1 = 'O S V Ě D Č E N Í';
  const title1W = boldFont.widthOfTextAtSize(title1, 15);
  page.drawText(title1, {
    x: MARGIN_LEFT + (CONTENT_WIDTH - title1W) / 2,
    y,
    size: 15,
    font: boldFont,
    color: black,
  });

  y -= 24;
  const title2 = 'o fyzické způsobilosti';
  const title2W = boldFont.widthOfTextAtSize(title2, 13.5);
  page.drawText(title2, {
    x: MARGIN_LEFT + (CONTENT_WIDTH - title2W) / 2,
    y,
    size: 13.5,
    font: boldFont,
    color: black,
  });

  // 5) Statutory subtitle
  y -= 30;
  const subtitleText =
    'uchazeče o přijetí do služebního poměru příslušníka Policie České republiky nebo příslušníka Policie České republiky pro výkon služby na služebním místě, pro účely § 15 odst. 4 a § 79 odst. 4 zákona č. 361/2003 Sb., o služebním poměru příslušníků bezpečnostních sborů';
  const subtitleTokens: WordToken[] = subtitleText.split(/\s+/).map((w) => ({ text: w, bold: false }));
  const subtitleLines = wrapStyledParagraph(subtitleTokens, regularFont, boldFont, 11.5, CONTENT_WIDTH);
  y = drawStyledLines(page, subtitleLines, MARGIN_LEFT, y, 16.5, regularFont, boldFont, 11.5, true);

  // 6) Personal data table (7 rows, 2 columns)
  y -= 16;
  const tableTop = y;
  const rowHeight = 28;
  const leftColW = 215;
  const rightColW = CONTENT_WIDTH - leftColW;

  const titleAndLastName = formatTitleAndLastName(participant.titleBefore, participant.lastName);

  // Confirmed decisions:
  // - certificateGroup: '2' when passed standard group 2, '2C' when passed via 2C exception (or group 2C), '3', '4'
  // - validity: EMPTY when Nesplnil/Nesplnila or incomplete; +18 months when Splnil/Splnila
  const tableRows: { label: string; value: string; boldLabel: boolean; boldValue?: boolean }[] = [
    { label: 'Hodnostní označení *', value: participant.rank.trim(), boldLabel: true },
    { label: 'Titul, příjmení', value: titleAndLastName, boldLabel: true },
    { label: 'Jméno', value: participant.firstName.trim(), boldLabel: true },
    { label: 'Datum narození uchazeče', value: participant.birthDateRaw.trim(), boldLabel: true },
    { label: 'Číslo služebního průkazu *', value: participant.serviceId.trim(), boldLabel: true },
    {
      label: 'Skupina fyz. způsobilosti **',
      value: evaluation.certificateGroup,
      boldLabel: true,
      boldValue: true,
    },
    {
      label: 'Platnost osvědčení do',
      value: evaluation.validityDateFormatted,
      boldLabel: false,
    },
  ];

  const tableHeight = tableRows.length * rowHeight;

  // Draw outer rectangle
  page.drawRectangle({
    x: MARGIN_LEFT,
    y: tableTop - tableHeight,
    width: CONTENT_WIDTH,
    height: tableHeight,
    borderColor: borderGray,
    borderWidth: 0.9,
  });

  // Vertical divider
  page.drawLine({
    start: { x: MARGIN_LEFT + leftColW, y: tableTop },
    end: { x: MARGIN_LEFT + leftColW, y: tableTop - tableHeight },
    thickness: 0.7,
    color: borderGray,
  });

  tableRows.forEach((row, idx) => {
    const rowTop = tableTop - idx * rowHeight;
    const rowBottom = rowTop - rowHeight;

    if (idx > 0) {
      page.drawLine({
        start: { x: MARGIN_LEFT, y: rowTop },
        end: { x: MARGIN_LEFT + CONTENT_WIDTH, y: rowTop },
        thickness: 0.7,
        color: borderGray,
      });
    }

    const labelFont = row.boldLabel ? boldFont : regularFont;
    const valueFont = row.boldValue ? boldFont : regularFont;
    const textY = rowBottom + 9;

    page.drawText(row.label, {
      x: MARGIN_LEFT + 8,
      y: textY,
      size: 11.5,
      font: labelFont,
      color: black,
    });

    if (row.value) {
      let valSize = 12;
      let valW = valueFont.widthOfTextAtSize(row.value, valSize);
      const maxCellTextW = rightColW - 14;
      if (valW > maxCellTextW) {
        valSize = Math.max(8.5, (valSize * maxCellTextW) / valW);
        valW = valueFont.widthOfTextAtSize(row.value, valSize);
      }
      page.drawText(row.value, {
        x: MARGIN_LEFT + leftColW + (rightColW - valW) / 2,
        y: textY,
        size: valSize,
        font: valueFont,
        color: black,
      });
    }
  });

  // 7) Footnotes under table
  y = tableTop - tableHeight - 16;
  page.drawText('* týká se jen příslušníka Policie České republiky', {
    x: MARGIN_LEFT,
    y,
    size: 9.5,
    font: regularFont,
    color: black,
  });
  y -= 14;
  page.drawText('** případně podskupina', {
    x: MARGIN_LEFT,
    y,
    size: 9.5,
    font: regularFont,
    color: black,
  });

  // 8) Result verdict paragraph: Bold Splnil/Splnila/Nesplnil/Nesplnila + legal sentence
  y -= 44;
  const verdictWord =
    evaluation.certificateVerdict ??
    (participant.gender === 'F' ? 'Nesplnila' : 'Nesplnil');

  const restWords =
    'požadavky na tělesnou zdatnost podle § 15 odst. 4, resp. § 79 odst. 4 zákona č. 361/2003 Sb., o služebním poměru příslušníků bezpečnostních sborů.'
      .split(/\s+/)
      .map((w) => ({ text: w, bold: false }));

  const verdictTokens: WordToken[] = [{ text: verdictWord, bold: true }, ...restWords];
  const verdictLines = wrapStyledParagraph(verdictTokens, regularFont, boldFont, 12, CONTENT_WIDTH);
  y = drawStyledLines(page, verdictLines, MARGIN_LEFT, y, 18, regularFont, boldFont, 12, false);

  // 9) Footer block: Datum konání testu (left) & Vedoucí komise (right); podpis/razítko pouze z uživatelské šablony
  const footerY = Math.min(y - 52, 200);
  const leftCenterX = MARGIN_LEFT + 95;
  const rightCenterX = MARGIN_LEFT + CONTENT_WIDTH - 105;

  const drawCenteredAt = (text: string, cx: number, cy: number, size: number, font: PDFFont) => {
    const w = font.widthOfTextAtSize(text, size);
    page.drawText(text, { x: cx - w / 2, y: cy, size, font, color: black });
  };

  drawCenteredAt('Datum konání testu', leftCenterX, footerY, 11.5, regularFont);
  drawCenteredAt('Vedoucí komise', rightCenterX, footerY, 11.5, regularFont);

  // Volné místo (~48 pt) pro podpis a razítko ze šablony nebo ruční podpis
  drawCenteredAt(testDateStr, leftCenterX, footerY - 34, 11.5, regularFont);

  // Subtle dotted/solid signature guide line above chairperson name
  page.drawLine({
    start: { x: rightCenterX - 95, y: footerY - 46 },
    end: { x: rightCenterX + 95, y: footerY - 46 },
    thickness: 0.5,
    color: rgb(0.65, 0.65, 0.65),
  });

  drawCenteredAt(session.chairperson.trim(), rightCenterX, footerY - 62, 10.5, regularFont);
}

/**
 * Souřadnice polí šablony osvědčení (PDF body, y odshora). Odpovídají prázdnému formuláři
 * vytvořenému z původního DOCX (Liberation Sans, A4 na výšku).
 */
const TEMPLATE_LAYOUT = {
  valueColumn: { left: 252.7, right: 531.5 },
  valueFontSize: 12,
  rowBaselines: {
    rank: 389.9,
    titleAndLastName: 411.9,
    firstName: 432.5,
    birthDate: 453.0,
    serviceId: 473.6,
    group: 494.1,
    validity: 514.7,
  },
  verdict: { left: 85.2, right: 533.75, firstBaseline: 582.5, lineHeight: 13.3, fontSize: 11.5, coverTop: 570, coverBottom: 601 },
  placeDate: { right: 538.7, baseline: 148.9, fontSize: 11.5, coverLeft: 424, coverRight: 546, coverTop: 136, coverBottom: 153 },
  testDate: { centerX: 178.9, baseline: 711.3, fontSize: 11.5 },
  total: { right: 533, baseline: 44, fontSize: 10 },
} as const;

const TEMPLATE_DEFAULT_PLACE = 'Hradci Králové';

const VERDICT_SENTENCE =
  'požadavky na tělesnou zdatnost podle § 15 odst. 4, resp. § 79 odst. 4 zákona č. 361/2003 Sb., o služebním poměru příslušníků bezpečnostních sborů.';

function drawTemplateValues(
  page: PDFPage,
  participant: Participant,
  session: TestSession,
  evaluation: EvaluationResult,
  regularFont: PDFFont,
  boldFont: PDFFont,
  printTotalInHeader: boolean,
): void {
  const L = TEMPLATE_LAYOUT;
  const black = rgb(0.06, 0.06, 0.06);
  const white = rgb(1, 1, 1);
  const yTop = (fromTop: number) => A4_HEIGHT - fromTop;
  const cover = (left: number, right: number, top: number, bottom: number) =>
    page.drawRectangle({
      x: left,
      y: yTop(bottom),
      width: right - left,
      height: bottom - top,
      color: white,
      borderWidth: 0,
    });

  if (printTotalInHeader) {
    const totalText = String(evaluation.totalPoints);
    const w = regularFont.widthOfTextAtSize(totalText, L.total.fontSize);
    page.drawText(totalText, {
      x: L.total.right - w,
      y: yTop(L.total.baseline),
      size: L.total.fontSize,
      font: regularFont,
      color: rgb(0.58, 0.58, 0.58),
    });
  }

  // Řádek „V … dne“ je v šabloně zarovnaný až k pravému okraji, takže se pro datum nedá doplnit;
  // překryjeme jej a vykreslíme celý zarovnaný doprava včetně data.
  const place = session.location.trim() || TEMPLATE_DEFAULT_PLACE;
  const placeDateText = `V ${place} dne ${formatCzechDate(session.testDate)}`;
  cover(L.placeDate.coverLeft, L.placeDate.coverRight, L.placeDate.coverTop, L.placeDate.coverBottom);
  const placeDateW = regularFont.widthOfTextAtSize(placeDateText, L.placeDate.fontSize);
  page.drawText(placeDateText, {
    x: L.placeDate.right - placeDateW,
    y: yTop(L.placeDate.baseline),
    size: L.placeDate.fontSize,
    font: regularFont,
    color: black,
  });

  const columnWidth = L.valueColumn.right - L.valueColumn.left;
  const drawValue = (value: string, baseline: number, font: PDFFont) => {
    if (!value) return;
    let size: number = L.valueFontSize;
    let width = font.widthOfTextAtSize(value, size);
    const maxWidth = columnWidth - 8;
    if (width > maxWidth) {
      size = Math.max(8, (size * maxWidth) / width);
      width = font.widthOfTextAtSize(value, size);
    }
    page.drawText(value, {
      x: L.valueColumn.left + (columnWidth - width) / 2,
      y: yTop(baseline),
      size,
      font,
      color: black,
    });
  };

  const rows = L.rowBaselines;
  drawValue(participant.rank.trim(), rows.rank, regularFont);
  drawValue(formatTitleAndLastName(participant.titleBefore, participant.lastName), rows.titleAndLastName, regularFont);
  drawValue(participant.firstName.trim(), rows.firstName, regularFont);
  drawValue(participant.birthDateRaw.trim(), rows.birthDate, regularFont);
  drawValue(participant.serviceId.trim(), rows.serviceId, regularFont);
  drawValue(evaluation.certificateGroup, rows.group, boldFont);
  drawValue(evaluation.validityDateFormatted, rows.validity, regularFont);

  // Věta začíná v šabloně jen mezerou; slovo Splnil/Nesplnil se do původního řádku nevejde,
  // proto větu překryjeme a stejný text vykreslíme znovu s předřazeným slovem.
  const verdictWord =
    evaluation.certificateVerdict ?? (participant.gender === 'F' ? 'Nesplnila' : 'Nesplnil');
  cover(L.verdict.left - 2, L.verdict.right + 4, L.verdict.coverTop, L.verdict.coverBottom);
  const tokens: WordToken[] = [verdictWord, ...VERDICT_SENTENCE.split(/\s+/)].map((text) => ({
    text,
    bold: true,
  }));
  const lines = wrapStyledParagraph(tokens, boldFont, boldFont, L.verdict.fontSize, L.verdict.right - L.verdict.left);
  drawStyledLines(
    page,
    lines,
    L.verdict.left,
    yTop(L.verdict.firstBaseline),
    L.verdict.lineHeight,
    boldFont,
    boldFont,
    L.verdict.fontSize,
  );

  const testDateText = formatCzechDate(session.testDate);
  const testDateW = regularFont.widthOfTextAtSize(testDateText, L.testDate.fontSize);
  page.drawText(testDateText, {
    x: L.testDate.centerX - testDateW / 2,
    y: yTop(L.testDate.baseline),
    size: L.testDate.fontSize,
    font: regularFont,
    color: black,
  });
}

/**
 * Generates an A4 Portrait PDF containing one certificate page per participant.
 * Fonts are embedded once and shared across all pages.
 */
export async function generateCertificatesPdf(
  participants: Participant[],
  session: TestSession,
  options: CertificateRenderOptions,
): Promise<Uint8Array> {
  const fonts = options.fonts ?? (await loadPdfFonts());
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const templateMode = Boolean(options.template);
  const regularFont = await pdfDoc.embedFont(templateMode ? fonts.sansRegular : fonts.serifRegular, {
    subset: true,
  });
  const boldFont = await pdfDoc.embedFont(templateMode ? fonts.sansBold : fonts.serifBold, {
    subset: true,
  });

  pdfDoc.setTitle(`Osvědčení o fyzické způsobilosti – ${session.title}`);
  pdfDoc.setCreator('Fyzotesty PČR Offline PWA');

  const templateLayer = await prepareTemplateLayer(pdfDoc, options.template);

  for (const participant of participants) {
    const page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
    templateLayer?.(page);
    const evaluation = evaluateParticipant(participant, session);
    const draw = templateLayer ? drawTemplateValues : drawCertificatePage;
    draw(page, participant, session, evaluation, regularFont, boldFont, options.printTotalInHeader);
  }

  return pdfDoc.save();
}

export async function generateSingleCertificatePdf(
  participant: Participant,
  session: TestSession,
  options: CertificateRenderOptions,
): Promise<Uint8Array> {
  return generateCertificatesPdf([participant], session, options);
}
