import { PDFDocument } from 'pdf-lib';
import type {
  CertificateTemplateAsset,
  CertificateTemplateBackup,
  CertificateTemplateMime,
} from '../types/models';
import { CERTIFICATE_TEMPLATE_ID } from '../types/models';

export const MAX_TEMPLATE_BYTES = 15 * 1024 * 1024;

export function detectTemplateMime(bytes: Uint8Array): CertificateTemplateMime | null {
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'application/pdf';
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

export async function buildTemplateAsset(
  fileName: string,
  bytes: Uint8Array,
): Promise<CertificateTemplateAsset> {
  if (bytes.byteLength === 0) {
    throw new Error('Soubor je prázdný.');
  }
  if (bytes.byteLength > MAX_TEMPLATE_BYTES) {
    throw new Error('Šablona je příliš velká (maximum 15 MB).');
  }
  const mimeType = detectTemplateMime(bytes);
  if (!mimeType) {
    throw new Error('Nepodporovaný formát. Nahrajte PDF, PNG nebo JPEG (A4 na výšku).');
  }
  if (mimeType === 'application/pdf') {
    try {
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
      if (doc.getPageCount() < 1) throw new Error('empty');
      const scratch = await PDFDocument.create();
      const [embedded] = await scratch.embedPdf(doc, [0]);
      scratch.addPage([595.28, 841.89]).drawPage(embedded);
      await scratch.save();
    } catch {
      throw new Error(
        'PDF šablonu se nepodařilo použít (poškozený, zašifrovaný nebo prázdný soubor bez obsahu na 1. straně).',
      );
    }
  }
  return {
    id: CERTIFICATE_TEMPLATE_ID,
    fileName: fileName || 'sablona',
    mimeType,
    data: new Uint8Array(bytes),
    size: bytes.byteLength,
    uploadedAt: new Date().toISOString(),
  };
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function templateToBackup(asset: CertificateTemplateAsset): CertificateTemplateBackup {
  return {
    fileName: asset.fileName,
    mimeType: asset.mimeType,
    dataBase64: bytesToBase64(asset.data),
    uploadedAt: asset.uploadedAt,
  };
}

export async function templateFromBackup(
  backup: CertificateTemplateBackup,
): Promise<CertificateTemplateAsset> {
  const asset = await buildTemplateAsset(backup.fileName, base64ToBytes(backup.dataBase64));
  return { ...asset, uploadedAt: backup.uploadedAt || asset.uploadedAt };
}
