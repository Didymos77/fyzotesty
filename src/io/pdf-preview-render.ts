import type { PDFDocumentProxy } from 'pdfjs-dist';

type PdfjsModule = typeof import('pdfjs-dist');

let pdfjsPromise: Promise<PdfjsModule> | null = null;
let workerConfigured = false;

/** Lazy-load pdf.js so the rest of the PWA stays lean until Náhled PDF opens. */
async function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist');
  }
  return pdfjsPromise;
}

async function ensurePdfjsWorker(pdfjs: PdfjsModule): Promise<void> {
  if (workerConfigured) return;
  if (typeof window !== 'undefined') {
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  }
  workerConfigured = true;
}

/**
 * Load PDF bytes for in-app preview. Copies the buffer because pdf.js may transfer it.
 */
export async function loadPdfForPreview(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  await ensurePdfjsWorker(pdfjs);
  const data = bytes.slice();
  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    isEvalSupported: false,
  });
  return loadingTask.promise;
}

/**
 * Rasterize one PDF page onto a canvas (Retina-aware). Used on iPad/PWA where
 * iframe/object + blob: PDF URLs stay blank in Safari.
 */
export async function renderPdfPageToCanvas(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  maxWidthCssPx: number,
): Promise<void> {
  const page = await pdf.getPage(pageNumber);
  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  const unscaled = page.getViewport({ scale: 1 });
  const fitScale = maxWidthCssPx > 0 ? maxWidthCssPx / unscaled.width : 1;
  const viewport = page.getViewport({ scale: fitScale * dpr });

  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
  canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Canvas 2D není k dispozici');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
}
