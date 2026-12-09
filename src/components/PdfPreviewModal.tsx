import { useEffect, useMemo } from 'react';
import { Share2, X } from 'lucide-react';
import { deliverFile } from '../io/exporter';

interface PdfPreviewModalProps {
  /** Object URL (`blob:…`) for application/pdf. Revoked on close by the parent or here. */
  url: string;
  title: string;
  fileName: string;
  onClose: () => void;
  onToast?: (text: string, tone?: 'success' | 'info' | 'warning') => void;
}

/**
 * In-app PDF náhled — works on iPad Safari/PWA where window.open after async
 * generation is blocked and standalone mode has no browser tabs.
 */
export function PdfPreviewModal({ url, title, fileName, onClose, onToast }: PdfPreviewModalProps) {
  const safeTitle = useMemo(() => title || 'Náhled PDF', [title]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleShare = async () => {
    try {
      const res = await fetch(url);
      const buf = new Uint8Array(await res.arrayBuffer());
      const mode = await deliverFile(buf, fileName, 'application/pdf', true);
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
          <div className="text-xs text-slate-400">Náhled v aplikaci (iPad / PWA)</div>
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
      <iframe
        title={safeTitle}
        src={url}
        className="min-h-0 flex-1 w-full border-0 bg-slate-800"
      />
    </div>
  );
}
