import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import type { PwaState, UpdateCheckResult } from '../hooks/usePwa';

interface PwaUpdateButtonProps {
  pwa: PwaState;
  variant?: 'header' | 'card';
  /** Called before the app reloads into the new version. */
  onBeforeApply?: () => void;
}

const MESSAGES: Record<Exclude<UpdateCheckResult, 'update-available'>, string> = {
  'up-to-date': 'Máte nejnovější verzi.',
  offline: 'Bez internetu nelze zkontrolovat aktualizace.',
  unavailable: 'Aktualizace nelze zkontrolovat (offline režim ještě není aktivní).',
};

export function PwaUpdateButton({ pwa, variant = 'header', onBeforeApply }: PwaUpdateButtonProps) {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const flash = (text: string) => {
    setMessage(text);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setMessage(null), 6000);
  };

  const apply = () => {
    setMessage('Načítám novou verzi…');
    onBeforeApply?.();
    pwa.applyUpdate();
  };

  const handleClick = async () => {
    if (checking) return;
    if (pwa.needRefresh) {
      apply();
      return;
    }
    setChecking(true);
    setMessage(null);
    try {
      const result = await pwa.checkForUpdate();
      if (result === 'update-available') apply();
      else flash(MESSAGES[result]);
    } finally {
      setChecking(false);
    }
  };

  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition active:scale-95 disabled:opacity-60';
  const look = pwa.needRefresh
    ? 'bg-amber-400 text-slate-900 hover:bg-amber-300 animate-pulse'
    : variant === 'header'
      ? 'bg-white/10 text-white hover:bg-white/20'
      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50';
  const size = variant === 'header' ? 'h-10 px-3.5 text-sm' : 'h-12 px-4 text-sm';

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={checking}
        title={
          pwa.needRefresh
            ? 'Je k dispozici nová verze aplikace – klepnutím ji načtete'
            : 'Zkontrolovat a načíst novou verzi aplikace'
        }
        className={`${base} ${look} ${size}`}
      >
        {checking ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <RefreshCw className="h-4 w-4" />
        )}
        {checking ? 'Kontroluji…' : pwa.needRefresh ? 'Aktualizovat (nová verze)' : 'Aktualizovat'}
      </button>
      {message && (
        <span
          role="status"
          className={`text-xs font-semibold ${variant === 'header' ? 'text-blue-100' : 'text-slate-600'}`}
        >
          {message}
        </span>
      )}
    </span>
  );
}
