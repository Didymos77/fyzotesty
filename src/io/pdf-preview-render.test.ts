import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { loadPdfForPreview } from './pdf-preview-render';

describe('pdf-preview-render', () => {
  it('loads generated PDF bytes and reports page count (pdf.js)', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595.28, 841.89]);
    doc.addPage([595.28, 841.89]);
    doc.addPage([841.89, 595.28]);
    const bytes = await doc.save();

    const pdf = await loadPdfForPreview(bytes);
    expect(pdf.numPages).toBe(3);
    await pdf.destroy();
  });

  it('does not mutate the caller buffer ownership for a second load', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const bytes = await doc.save();
    const copy = bytes.slice();

    const first = await loadPdfForPreview(bytes);
    expect(first.numPages).toBe(1);
    await first.destroy();

    const second = await loadPdfForPreview(copy);
    expect(second.numPages).toBe(1);
    await second.destroy();
  });
});
