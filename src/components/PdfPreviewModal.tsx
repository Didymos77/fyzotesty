import { useEffect, useMemo, useRef, useState } from 'react';
import { Share2, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { deliverFile } from '../io/exporter';
import { loadPdfForPreview, renderPdfPageToCanvas } from '../io/pdf-preview-render';

interface PdfPreviewModalProps {
  /** Raw PDF bytes (preferred over blob iframe — iOS Safari cannot show PDF in iframe). */
  bytes: Uint8Array;
  title: string;
  fileName: string;
  onClose: () => void;
  onToast?: (text: string, tone?: 'success' | 'info' | 'warning') => void;
}

/**
 * In-app PDF náhled — vykreslí stránky na canvas přes pdf.js.
 * Na iPad Safari/PWA iframe/object s blob: URL zůstává prázdný; desktop dál
 * může otevřít PDF v novém okně (viz ResultsExportView + assignPdfToWindow).
 */
export function PdfPreviewModal({ bytes, title, fileName, onClose, onToast }: PdfPreviewModalProps) {
  const safeTitle = useMemo(() => title || 'Náhled PDF', [title]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [statusText, setStatusText] = useState('Načítám PDF…');
  const [pageCount, setPageCount] = useState(0);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let pdf: PDFDocumentProxy | null = null;

    const run = async () => {
      setStatus('loading');
      setStatusText('Načítám PDF…');
      setErrorDetail(null);
      setPageCount(0);

      const host = scrollRef.current;
      if (!host) return;
      host.replaceChildren();

      try {
        pdf = await loadPdfForPreview(bytes);
        if (cancelled) {
          await pdf.destroy();
          return;
        }

        const total = pdf.numPages;
        setPageCount(total);
        setStatusText(`Vykresluji stránky (0 / ${total})…`);

        const width = Math.max(280, Math.min(host.clientWidth - 24, 900));

        for (let pageNum = 1; pageNum <= total; pageNum++) {
          if (cancelled) break;

          const wrap = document.createElement('div');
          wrap.className =
            'mx-auto mb-4 w-full max-w-[900px] overflow-hidden rounded-lg bg-white shadow-md';
          const canvas = document.createElement('canvas');
          canvas.className = 'block h-auto w-full';
          canvas.setAttribute('aria-label', `Strana ${pageNum} z ${total}`);
          wrap.appendChild(canvas);
          host.appendChild(wrap);

          await renderPdfPageToCanvas(pdf, pageNum, canvas, width);
          if (!cancelled) {
            setStatusText(`Vykresluji stránky (${pageNum} / ${total})…`);
          }
        }

        if (!cancelled) {
          setStatus('ready');
          setStatusText(`${total} ${total === 1 ? 'strana' : 'stran'}`);
        }
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'neznámá chyba';
        setStatus('error');
        setErrorDetail(message);
        setStatusText('Náhled se nepodařilo vykreslit');
        onToast?.(`Náhled PDF selhal: ${message}`, 'warning');
      } finally {
        if (pdf) {
          try {
            await pdf.destroy();
          } catch {
            // ignore
          }
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [bytes, onToast]);

  const handleShare = async () => {
    try {
      const mode = await deliverFile(bytes, fileName, 'application/pdf', true);
      onToast?.(
        mode === 'shared' ? 'PDF připraveno ke sdílení.' : 'PDF staženo / uloženo.',
        'success',
      );
    } catch (err) {
      onToast?.(
        `Sdílení PDF selhalo: ${err instanceof Error ? err.message : 'neznámá chyba'}`,
        'warning',
      );
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-950 text-white safe-top safe-bottom">
      <div className="flex items-center justify-between gap-3 border-b border-slate-700 bg-slate-900 px-3 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">{safeTitle}</div>
          <div className="text-xs text-slate-400">
            Náhled v aplikaci (iPad / PWA)
            {pageCount > 0 ? ` · ${statusText}` : status !== 'ready' ? ` · ${statusText}` : ''}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 text-sm font-semibold hover:bg-slate-700 active:scale-95"
          >
            <Share2 className="h-4 w-4" />
            Uložit / Sdílet
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-sm font-bold text-slate-950 hover:bg-amber-400 active:scale-95"
          >
            <X className="h-4 w-4" />
            Zavřít
          </button>
        </div>
      </div>

      {status === 'loading' && (
        <div className="border-b border-slate-800 bg-slate-900/80 px-4 py-2 text-center text-sm text-slate-300">
          {statusText}
        </div>
      )}

      {status === 'error' && (
        <div className="mx-3 mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <p className="font-semibold">Stránky PDF se nepodařilo zobrazit v aplikaci.</p>
          <p className="mt-1 text-amber-100/80">
            Použijte <strong>Uložit / Sdílet</strong> a otevřete soubor v prohlížeči souborů nebo v
            aplikaci Soubory.
            {errorDetail ? ` (${errorDetail})` : ''}
          </p>
        </div>
      )}

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-800 px-3 py-4"
        role="document"
        aria-label={safeTitle}
      />
    </div>
  );
}
