import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Timer, Undo2, X } from 'lucide-react';
import { calculateDisciplinePoints, formatRunSeconds } from '../engine/scoring';
import type { Participant } from '../types/models';
import { playBeep } from '../utils/audio';

interface GroupStopwatchModalProps {
  open: boolean;
  participants: Participant[];
  onClose: () => void;
  onRecordFinish: (participantId: string, totalSec: number) => Promise<void>;
  onClearFinish: (participantId: string) => Promise<void>;
}

export function GroupStopwatchModal({
  open,
  participants,
  onClose,
  onRecordFinish,
  onClearFinish,
}: GroupStopwatchModalProps) {
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startAnchorRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    startAnchorRef.current = performance.now() - elapsedMs;
    const tick = () => {
      if (startAnchorRef.current !== null) {
        setElapsedMs(performance.now() - startAnchorRef.current);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [running]);

  if (!open) return null;

  const totalSec = Math.floor(elapsedMs / 1000);
  const tenths = Math.floor((elapsedMs % 1000) / 100);
  const finishedCount = participants.filter((p) => p.performances.test_5 !== undefined).length;

  const handleToggleRun = () => {
    playBeep(running ? 620 : 980, 140, 0.25);
    setRunning((r) => !r);
  };

  const handleReset = () => {
    if (elapsedMs > 0 && !window.confirm('Vynulovat stopky? (Již uložené časy běžců zůstanou zachovány.)')) {
      return;
    }
    setRunning(false);
    setElapsedMs(0);
  };

  const handleTapRunner = async (p: Participant) => {
    if (p.performances.test_5 !== undefined) return;
    const secToSave = Math.max(1, totalSec);
    playBeep(1100, 80, 0.2);
    await onRecordFinish(p.id, secToSave);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900 text-white safe-top safe-bottom">
      {/* Top stopwatch header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 bg-slate-950 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Timer className="h-6 w-6 text-amber-400" />
          <div>
            <h2 className="text-base font-bold">Hromadné stopky – Běh 1000 m</h2>
            <p className="text-xs text-slate-400">
              V cíli klepněte na kartu běžce se startovním číslem ({finishedCount}/{participants.length} v cíli)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            onClose();
          }}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-slate-800 px-4 text-sm font-semibold hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
          Zavřít stopky
        </button>
      </div>

      {/* Big live clock + controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900 px-6 py-4">
        <div className="text-5xl sm:text-6xl font-black tracking-tight tabular-nums text-amber-300">
          {formatRunSeconds(totalSec)}
          <span className="text-2xl sm:text-3xl text-slate-400">.{tenths}</span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleRun}
            className={`inline-flex h-14 min-w-[140px] items-center justify-center gap-2 rounded-2xl px-6 text-lg font-black shadow-lg active:scale-95 transition ${
              running
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            {running ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}
            {running ? 'PAUZA' : elapsedMs > 0 ? 'POKRAČOVAT' : 'START'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-14 items-center gap-2 rounded-2xl border border-slate-700 bg-slate-800 px-4 text-sm font-bold text-slate-200 hover:bg-slate-700"
          >
            <RotateCcw className="h-5 w-5" />
            Reset
          </button>
        </div>
      </div>

      {/* Runner cards grid */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {participants.map((p) => {
            const runPerf = p.performances.test_5;
            const done = runPerf !== undefined;
            const pts =
              runPerf && runPerf.status === 'ok'
                ? calculateDisciplinePoints('test_5', runPerf.totalSec)
                : runPerf?.status === 'dns_dnf'
                  ? 0
                  : null;
            const badgeNum = p.startNumber ?? p.order;

            return (
              <div
                key={p.id}
                onClick={() => void handleTapRunner(p)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void handleTapRunner(p);
                  }
                }}
                className={`relative flex min-h-[104px] flex-col justify-between rounded-2xl border-2 p-3.5 text-left transition select-none ${
                  done
                    ? 'border-emerald-600/70 bg-emerald-950/60'
                    : 'cursor-pointer border-slate-700 bg-slate-800 hover:border-amber-400 active:scale-95 active:bg-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex h-10 min-w-[44px] items-center justify-center rounded-xl px-2 text-lg font-black tabular-nums ${
                      done ? 'bg-emerald-600 text-white' : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    #{badgeNum}
                  </span>

                  {done ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onClearFinish(p.id);
                      }}
                      title="Zrušit zaznamenaný čas"
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-800/90 px-2 text-xs font-semibold text-slate-300 hover:bg-red-700 hover:text-white"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Zrušit
                    </button>
                  ) : (
                    <span className="rounded bg-slate-700 px-1.5 py-0.5 text-xs font-bold text-slate-300">
                      Sk. {p.group}
                    </span>
                  )}
                </div>

                <div className="mt-2">
                  <div className="truncate text-base font-bold text-white">
                    {p.lastName} {p.firstName}
                  </div>
                  {done && runPerf ? (
                    <div className="mt-1 flex items-center gap-2 text-sm font-black text-emerald-300 tabular-nums">
                      <Check className="h-4 w-4" />
                      {runPerf.status === 'dns_dnf'
                        ? 'DNS/DNF (0 b.)'
                        : `${formatRunSeconds(runPerf.totalSec)} (${pts} b.)`}
                    </div>
                  ) : (
                    <div className="mt-1 text-xs font-medium text-amber-300/90">
                      {elapsedMs > 0
                        ? `Klepněte pro zápis ${formatRunSeconds(totalSec)}`
                        : 'Spusťte stopky'}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
