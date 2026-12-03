import type { CertificateTemplateAsset, Participant, TestSession } from '../types/models';
import { sanitizeFilename } from '../utils/format';
import type { EmailAttachment } from './email';
import {
  certificateFileName,
  generateCompleteSessionZip,
  generateIndividualCertificatesZip,
  generateSummaryCsv,
  generateSummaryXlsx,
} from './exporter';
import { generateCertificatesPdf, generateSingleCertificatePdf } from './pdf-certificate';
import { generateSummaryPdf } from './pdf-summary';

export type EmailExportKind =
  | 'certificate_single'
  | 'certs_bulk_pdf'
  | 'certs_zip'
  | 'summary_xlsx'
  | 'summary_csv'
  | 'summary_pdf'
  | 'complete_zip';

export const EMAIL_EXPORT_LABELS: Record<EmailExportKind, string> = {
  certificate_single: 'Osvědčení PDF (jeden účastník)',
  certs_bulk_pdf: 'Hromadné osvědčení PDF',
  certs_zip: 'ZIP jednotlivých osvědčení',
  summary_xlsx: 'Souhrnná tabulka Excel (.xlsx)',
  summary_csv: 'Souhrnná tabulka CSV',
  summary_pdf: 'Souhrnná tabulka PDF (A4 na šířku)',
  complete_zip: 'Kompletní balíček (ZIP)',
};

export interface BuildAttachmentContext {
  session: TestSession;
  /** Všichni přítomní účastníci (pořadí jako v tabulce výsledků). */
  ordered: Participant[];
  /** Účastníci podle zvoleného rozsahu osvědčení. */
  certificateTargets: Participant[];
  /** Pro `certificate_single`. */
  single?: { participant: Participant; index: number };
  printTotalInHeader: boolean;
  template: CertificateTemplateAsset | null | undefined;
}

export async function buildEmailAttachments(
  kind: EmailExportKind,
  ctx: BuildAttachmentContext,
): Promise<EmailAttachment[]> {
  const { session, ordered, certificateTargets, printTotalInHeader, template } = ctx;
  const datePrefix = sanitizeFilename(session.testDate || 'termin');

  switch (kind) {
    case 'certificate_single': {
      if (!ctx.single) throw new Error('Není vybrán účastník.');
      const bytes = await generateSingleCertificatePdf(ctx.single.participant, session, {
        printTotalInHeader,
        template,
      });
      return [
        {
          fileName: certificateFileName(ctx.single.participant, ctx.single.index),
          mimeType: 'application/pdf',
          bytes,
        },
      ];
    }
    case 'certs_bulk_pdf': {
      const bytes = await generateCertificatesPdf(certificateTargets, session, {
        printTotalInHeader,
        template,
      });
      return [
        { fileName: `${datePrefix}_osvedceni_hromadne.pdf`, mimeType: 'application/pdf', bytes },
      ];
    }
    case 'certs_zip': {
      const bytes = await generateIndividualCertificatesZip(
        certificateTargets,
        session,
        printTotalInHeader,
        undefined,
        template,
      );
      return [
        { fileName: `${datePrefix}_osvedceni_jednotlive.zip`, mimeType: 'application/zip', bytes },
      ];
    }
    case 'summary_xlsx':
      return [
        {
          fileName: `${datePrefix}_vysledky.xlsx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          bytes: generateSummaryXlsx(ordered, session),
        },
      ];
    case 'summary_csv':
      return [
        {
          fileName: `${datePrefix}_vysledky.csv`,
          mimeType: 'text/csv',
          bytes: generateSummaryCsv(ordered, session),
        },
      ];
    case 'summary_pdf':
      return [
        {
          fileName: `${datePrefix}_vysledky.pdf`,
          mimeType: 'application/pdf',
          bytes: await generateSummaryPdf(ordered, session),
        },
      ];
    case 'complete_zip': {
      const bytes = await generateCompleteSessionZip(
        ordered,
        session,
        printTotalInHeader,
        undefined,
        template,
      );
      return [
        { fileName: `${datePrefix}_fyzotesty_komplet.zip`, mimeType: 'application/zip', bytes },
      ];
    }
  }
}
