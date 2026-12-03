import { CheckCircle2, Info, RotateCcw, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'success' | 'info' | 'warning';
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const bgClass =
    toast.tone === 'warning'
      ? 'bg-amber-900 text-amber-50 border-amber-700'
      : toast.tone === 'info'
        ? 'bg-slate-800 text-white border-slate-700'
        : 'bg-emerald-900 text-emerald-50 border-emerald-700';

  return (
    <div className="pointer-events-none fixed left-1/2 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] w-full max-w-xl -translate-x-1/2 px-4">
      <div
        className={`pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-3 shadow-xl ${bgClass}`}
      >
        {toast.tone === 'success' || !toast.tone ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
        ) : (
          <Info className="h-5 w-5 shrink-0 text-amber-300" />
        )}
        <span className="flex-1 text-sm font-medium">{toast.text}</span>
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            onClick={() => {
              toast.onAction?.();
              onDismiss();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-sm font-semibold hover:bg-white/25 active:scale-95 transition"
          >
            <RotateCcw className="h-4 w-4" />
            {toast.actionLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Zavřít upozornění"
          className="rounded-lg p-1 hover:bg-white/15"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
