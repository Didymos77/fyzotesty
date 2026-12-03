import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Flag,
  ListFilter,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Undo2,
  UserPlus,
  X,
} from 'lucide-react';
import { calculateDisciplinePoints, formatRunSeconds } from '../engine/scoring';
import {
  clampLapCount,
  clampLapState,
  currentLap,
  DEFAULT_LAP_COUNT,
  isOnFinalLap,
  MAX_LAP_COUNT,
  MIN_LAP_COUNT,
  registerLapTap,
  undoLap,
  type LapState,
} from '../engine/laps';
import {
  addHeat,
  assignBibRange,
  DEFAULT_HEAT_COUNT,
  filterRunners,
  heatProgress,
  MAX_HEAT_COUNT,
  MIN_HEAT_COUNT,
  removeLastHeat,
  sanitizeHeatState,
  toggleHeatAssignment,
  type HeatState,
  type HeatView,
} from '../engine/heats';
import {
  EMPTY_STOPWATCH,
  heatsStorageKey,
  isStopwatchRunning,
  loadStopwatchSnapshot,
  pauseStopwatch,
  saveStopwatchSnapshot,
  startStopwatch,
  stopwatchElapsedMs,
  type StopwatchSnapshot,
} from '../engine/stopwatch';
import type { Participant } from '../types/models';
import { playBeep } from '../utils/audio';

const LAP_COUNT_STORAGE_KEY = 'fyzotesty.stopwatch.lapCount';

function loadHeatState(sessionId: string): HeatState {
  try {
    const raw = window.localStorage.getItem(heatsStorageKey(sessionId));
    return sanitizeHeatState(raw ? JSON.parse(raw) : null);
  } catch {
    return { heatCount: DEFAULT_HEAT_COUNT, assignments: {} };
  }
}

function saveHeatState(sessionId: string, state: HeatState) {
  try {
    window.localStorage.setItem(heatsStorageKey(sessionId), JSON.stringify(state));
  } catch {
    // Storage may be unavailable; heats then only last for this session.
  }
}

function loadLapCount(): number {
  try {
    const raw = window.localStorage.getItem(LAP_COUNT_STORAGE_KEY);
    return raw ? clampLapCount(Number(raw)) : DEFAULT_LAP_COUNT;
  } catch {
    return DEFAULT_LAP_COUNT;
  }
}

interface GroupStopwatchModalProps {
  open: boolean;
  sessionId: string;
  onRunningChange?: (running: boolean) => void;
  participants: Participant[];
  onClose: () => void;
  onRecordFinish: (participantId: string, totalSec: number) => Promise<void>;
  onClearFinish: (participantId: string) => Promise<void>;
}

export function GroupStopwatchModal({
  open,
  sessionId,
  onRunningChange,
  participants,
  onClose,
  onRecordFinish,
  onClearFinish,
}: GroupStopwatchModalProps) {
  const [snapshot, setSnapshot] = useState<StopwatchSnapshot>(() =>
    loadStopwatchSnapshot(sessionId, Date.now()),
  );
  const running = isStopwatchRunning(snapshot);
  const laps = snapshot.laps;
  const [elapsedMs, setElapsedMs] = useState(() => stopwatchElapsedMs(snapshot, Date.now()));
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const rafRef = useRef<number | null>(null);
  const [lapCount, setLapCount] = useState<number>(loadLapCount);
  const [finalLapAlert, setFinalLapAlert] = useState<string | null>(null);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [heatState, setHeatState] = useState<HeatState>(() => loadHeatState(sessionId));
  const [heatView, setHeatView] = useState<HeatView>('all');
  const [onlyWithoutTime, setOnlyWithoutTime] = useState(false);
  const [assignMode, setAssignMode] = useState(false);
  const [rangeFrom, setRangeFrom] = useState('');
  const [rangeTo, setRangeTo] = useState('');
  const [rangeMessage, setRangeMessage] = useState<string | null>(null);

  const runners = useMemo(
    () => participants.map((p) => ({ id: p.id, hasTime: p.performances.test_5 !== undefined })),
    [participants],
  );
  const { assignments } = heatState;
  const visibleIds = useMemo(
    () =>
      new Set(
        filterRunners(runners, assignments, heatView, onlyWithoutTime).map((r) => r.id),
      ),
    [runners, assignments, heatView, onlyWithoutTime],
  );

  useEffect(() => {
    saveStopwatchSnapshot(sessionId, snapshot);
  }, [sessionId, snapshot]);

  useEffect(() => {
    onRunningChange?.(running);
  }, [running, onRunningChange]);

  useEffect(() => {
    if (!open) return;
    const sync = () => setElapsedMs(stopwatchElapsedMs(snapshotRef.current, Date.now()));
    sync();
    if (!running) return;
    const tick = () => {
      sync();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', sync);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [open, running]);

  const setLaps = (updater: (prev: Record<string, LapState>) => Record<string, LapState>) => {
    setSnapshot((prev) => ({ ...prev, laps: updater(prev.laps) }));
  };

  useEffect(() => {
    return () => {
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    };
  }, []);

  if (!open) return null;

  const totalSec = Math.floor(elapsedMs / 1000);
  const tenths = Math.floor((elapsedMs % 1000) / 100);
  const finishedCount = participants.filter((p) => p.performances.test_5 !== undefined).length;

  const updateHeatState = (next: HeatState) => {
    setHeatState(next);
    saveHeatState(sessionId, next);
  };

  const handleAddHeat = () => updateHeatState(addHeat(heatState));

  const handleRemoveHeat = () => {
    const last = heatState.heatCount;
    const affected = Object.values(heatState.assignments).filter((h) => h === last).length;
    if (affected > 0 && !window.confirm(`Odebrat Rozběh ${last}? (${affected} běžců bude bez rozběhu.)`)) {
      return;
    }
    updateHeatState(removeLastHeat(heatState));
    if (heatView === last) {
      setHeatView('all');
      setAssignMode(false);
    }
  };

  const handleSelectView = (view: HeatView) => {
    setHeatView(view);
    setRangeMessage(null);
    if (view === 'all') setAssignMode(false);
  };

  const handleAssignRange = () => {
    if (typeof heatView !== 'number') return;
    const from = Number.parseInt(rangeFrom, 10);
    const to = Number.parseInt(rangeTo.trim() === '' ? rangeFrom : rangeTo, 10);
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      setRangeMessage('Zadejte číslo „od“ (a případně „do“).');
      return;
    }
    const result = assignBibRange(
      assignments,
      participants.map((p) => ({ id: p.id, bib: p.startNumber ?? p.order })),
      from,
      to,
      heatView,
    );
    if (result.count === 0) {
      setRangeMessage('V tomto rozsahu není žádný běžec.');
      return;
    }
    updateHeatState({ ...heatState, assignments: result.assignments });
    setRangeMessage(`Do Rozběhu ${heatView} zařazeno ${result.count} běžců.`);
  };

  const listRunners = assignMode ? participants : participants.filter((p) => visibleIds.has(p.id));
  const viewProgress = heatProgress(runners, assignments, heatView);

  const handleToggleRun = () => {
    playBeep(running ? 620 : 980, 140, 0.25);
    setSnapshot((prev) =>
      isStopwatchRunning(prev) ? pauseStopwatch(prev, Date.now()) : startStopwatch(prev, Date.now()),
    );
  };

  const handleReset = () => {
    if (elapsedMs > 0 && !window.confirm('Vynulovat stopky? (Již uložené časy běžců zůstanou zachovány.)')) {
      return;
    }
    setSnapshot(EMPTY_STOPWATCH);
    setElapsedMs(0);
    setFinalLapAlert(null);
  };

  const handleChangeLapCount = (next: number) => {
    const clamped = clampLapCount(next);
    setLapCount(clamped);
    try {
      window.localStorage.setItem(LAP_COUNT_STORAGE_KEY, String(clamped));
    } catch {
      // Storage may be unavailable; the setting then only lasts for this session.
    }
    setLaps((prev) => {
      const out: Record<string, LapState> = {};
      for (const [id, state] of Object.entries(prev)) {
        out[id] = clampLapState(state, clamped);
      }
      return out;
    });
  };

  const showFinalLapAlert = (p: Participant) => {
    const text = `POSLEDNÍ KOLO – #${p.startNumber ?? p.order} ${p.lastName} ${p.firstName}`;
    setFinalLapAlert(text);
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    alertTimerRef.current = setTimeout(() => setFinalLapAlert(null), 6000);
    playBeep(1320, 160, 0.3);
    setTimeout(() => playBeep(1320, 160, 0.3), 240);
  };

  const handleTapRunner = async (p: Participant) => {
    if (assignMode) {
      if (typeof heatView === 'number') {
        updateHeatState({
          ...heatState,
          assignments: toggleHeatAssignment(assignments, p.id, heatView),
        });
      }
      return;
    }
    if (p.performances.test_5 !== undefined) return;
    const tapElapsedMs = stopwatchElapsedMs(snapshotRef.current, Date.now());
    if (tapElapsedMs <= 0) return;
    const result = registerLapTap(laps[p.id], lapCount, tapElapsedMs);
    if (result.kind === 'ignored') return;
    setLaps((prev) => ({ ...prev, [p.id]: result.state }));
    if (result.kind === 'lap') {
      playBeep(900, 70, 0.2);
    } else if (result.kind === 'final_lap') {
      showFinalLapAlert(p);
    } else {
      playBeep(1100, 80, 0.2);
      await onRecordFinish(p.id, Math.max(1, Math.floor(tapElapsedMs / 1000)));
    }
  };

  const handleUndoLap = (p: Participant) => {
    setLaps((prev) => ({ ...prev, [p.id]: undoLap(prev[p.id]) }));
  };

  const handleClearFinish = async (p: Participant) => {
    setLaps((prev) => ({ ...prev, [p.id]: { completed: Math.max(0, lapCount - 1) } }));
    await onClearFinish(p.id);
  };

  return (
    <div className="fixed inset-x-0 top-0 z-50 flex h-dvh flex-col bg-slate-900 text-white safe-top safe-bottom">
      {/* Top stopwatch header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 bg-slate-950 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Timer className="h-6 w-6 text-amber-400" />
          <div>
            <h2 className="text-base font-bold">Hromadné stopky – Běh 1000 m</h2>
            <p className="text-xs text-slate-400">
              Při každém průchodu klepněte na startovní číslo běžce ({finishedCount}/{participants.length} v cíli)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-slate-800 px-4 text-sm font-semibold hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
          {running ? 'Skrýt (stopky běží dál)' : 'Zavřít stopky'}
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

      {/* Lap count setting */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-6 py-2.5">
        <div className="flex items-center gap-3">
          <Flag className="h-5 w-5 text-sky-300" />
          <span className="text-sm font-bold text-slate-200">Počet kol</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Méně kol"
              disabled={lapCount <= MIN_LAP_COUNT}
              onClick={() => handleChangeLapCount(lapCount - 1)}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 active:scale-95 disabled:opacity-40"
            >
              <Minus className="h-5 w-5" />
            </button>
            <span className="min-w-[3rem] text-center text-3xl font-black tabular-nums text-sky-300">
              {lapCount}
            </span>
            <button
              type="button"
              aria-label="Více kol"
              disabled={lapCount >= MAX_LAP_COUNT}
              onClick={() => handleChangeLapCount(lapCount + 1)}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 active:scale-95 disabled:opacity-40"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
          <div className="hidden gap-1.5 sm:flex">
            {[3, 10, 11].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleChangeLapCount(n)}
                className={`h-10 min-w-[44px] rounded-lg px-2.5 text-sm font-bold ${
                  lapCount === n ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-400">
          Klepnutí na číslo = další kolo; klepnutí v posledním kole = cíl a zápis času ze stopek.
        </p>
      </div>

      {/* Heat + time filters */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Rozběh">
          <button
            type="button"
            role="tab"
            aria-selected={heatView === 'all'}
            onClick={() => handleSelectView('all')}
            className={`h-12 min-w-[64px] rounded-xl px-4 text-sm font-bold active:scale-95 ${
              heatView === 'all' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Všichni
          </button>
          {Array.from({ length: heatState.heatCount }, (_, i) => i + 1).map((n) => {
            const prog = heatProgress(runners, assignments, n);
            return (
              <button
                key={n}
                type="button"
                role="tab"
                aria-selected={heatView === n}
                onClick={() => handleSelectView(n)}
                className={`h-12 min-w-[64px] rounded-xl px-3.5 text-sm font-bold active:scale-95 ${
                  heatView === n ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Rozběh {n}
                <span className="ml-1.5 text-xs font-semibold opacity-80">
                  {prog.done}/{prog.total}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            aria-label="Přidat rozběh"
            disabled={heatState.heatCount >= MAX_HEAT_COUNT}
            onClick={handleAddHeat}
            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 active:scale-95 disabled:opacity-40"
          >
            <Plus className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Odebrat poslední rozběh"
            disabled={heatState.heatCount <= MIN_HEAT_COUNT}
            onClick={handleRemoveHeat}
            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 active:scale-95 disabled:opacity-40"
          >
            <Minus className="h-5 w-5" />
          </button>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={onlyWithoutTime}
            onClick={() => setOnlyWithoutTime((v) => !v)}
            className={`inline-flex h-12 items-center gap-2 rounded-xl px-4 text-sm font-bold active:scale-95 ${
              onlyWithoutTime ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <ListFilter className="h-4 w-4" />
            jen bez času
          </button>
          <button
            type="button"
            aria-pressed={assignMode}
            disabled={heatView === 'all'}
            onClick={() => setAssignMode((v) => !v)}
            title={heatView === 'all' ? 'Nejprve vyberte rozběh' : undefined}
            className={`inline-flex h-12 items-center gap-2 rounded-xl px-4 text-sm font-bold active:scale-95 disabled:opacity-40 ${
              assignMode ? 'bg-violet-500 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            {assignMode ? 'Hotovo' : heatView === 'all' ? 'Přiřadit běžce (vyberte rozběh)' : `Přiřadit běžce do R${heatView}`}
          </button>
        </div>
      </div>

      {assignMode && typeof heatView === 'number' && (
        <div className="space-y-2 bg-violet-900/70 px-4 py-2.5 text-sm font-semibold text-violet-100">
          <p className="text-center">
            Klepnutím na kartu zařadíte / vyřadíte běžce z Rozběhu {heatView} ({viewProgress.total} zařazeno). Časy se v tomto režimu nezapisují. Až budete hotovi, klepněte na „Hotovo“.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span>Rychle podle čísel:</span>
            <label className="flex items-center gap-1.5">
              od
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={rangeFrom}
                onChange={(e) => setRangeFrom(e.target.value)}
                className="h-11 w-20 rounded-lg border border-violet-300 bg-white px-2 text-center text-base font-bold text-slate-900"
              />
            </label>
            <label className="flex items-center gap-1.5">
              do
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={rangeTo}
                onChange={(e) => setRangeTo(e.target.value)}
                className="h-11 w-20 rounded-lg border border-violet-300 bg-white px-2 text-center text-base font-bold text-slate-900"
              />
            </label>
            <button
              type="button"
              onClick={handleAssignRange}
              className="h-11 rounded-lg bg-violet-500 px-4 text-sm font-bold text-white hover:bg-violet-400 active:scale-95"
            >
              Zařadit čísla do Rozběhu {heatView}
            </button>
            {rangeMessage && <span className="text-violet-200">{rangeMessage}</span>}
          </div>
        </div>
      )}

      {!assignMode && heatView === 'all' && Object.keys(assignments).length === 0 && (
        <div className="bg-slate-800/60 px-4 py-1.5 text-center text-xs text-slate-300">
          Víc skupin po sobě? Vyberte „Rozběh 1“ → „Přiřadit běžce“ a zařaďte např. čísla 1–10; pak totéž pro Rozběh 2 (11–20).
        </div>
      )}

      {finalLapAlert && (
        <button
          type="button"
          onClick={() => setFinalLapAlert(null)}
          role="alert"
          className="flex items-center justify-center gap-3 bg-red-600 px-4 py-3.5 text-center text-xl font-black text-white animate-pulse"
        >
          <Flag className="h-6 w-6" />
          {finalLapAlert}
        </button>
      )}

      {/* Runner cards grid */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {listRunners.length === 0 && (
            <p className="col-span-full py-10 text-center text-base font-semibold text-slate-400">
              {onlyWithoutTime
                ? 'Všichni běžci v tomto výběru už mají čas.'
                : 'V tomto rozběhu zatím nejsou žádní běžci.'}
              {!onlyWithoutTime && !assignMode && typeof heatView === 'number' && (
                <span className="mt-3 block">
                  <button
                    type="button"
                    onClick={() => setAssignMode(true)}
                    className="inline-flex h-12 items-center gap-2 rounded-xl bg-violet-500 px-5 text-sm font-bold text-white hover:bg-violet-400 active:scale-95"
                  >
                    <UserPlus className="h-4 w-4" />
                    Přiřadit běžce do Rozběhu {heatView}
                  </button>
                </span>
              )}
            </p>
          )}
          {listRunners.map((p) => {
            const runPerf = p.performances.test_5;
            const done = runPerf !== undefined;
            const pts =
              runPerf && runPerf.status === 'ok'
                ? calculateDisciplinePoints('test_5', runPerf.totalSec)
                : runPerf?.status === 'dns_dnf'
                  ? 0
                  : null;
            const badgeNum = p.startNumber ?? p.order;
            const lapState = laps[p.id];
            const lap = currentLap(lapState, lapCount);
            const finalLap = !done && isOnFinalLap(lapState, lapCount);
            const lapsDone = lapState?.completed ?? 0;
            const heatOfRunner = assignments[p.id];
            const inActiveHeat = typeof heatView === 'number' && heatOfRunner === heatView;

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
                  assignMode
                    ? `cursor-pointer active:scale-95 ${
                        inActiveHeat
                          ? 'border-violet-400 bg-violet-950/70'
                          : done
                            ? 'border-emerald-600/40 bg-emerald-950/30 opacity-70'
                            : 'border-slate-700 bg-slate-800 opacity-70'
                      }`
                    : done
                    ? 'border-emerald-600/70 bg-emerald-950/60'
                    : finalLap
                      ? 'cursor-pointer border-red-500 bg-red-950/60 hover:border-red-300 active:scale-95'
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

                  {assignMode ? (
                    <span className="flex items-center gap-1.5">
                      {inActiveHeat && <Check className="h-5 w-5 text-violet-300" />}
                      {heatOfRunner !== undefined && (
                        <span className="rounded bg-sky-700 px-1.5 py-0.5 text-xs font-bold text-white">
                          R{heatOfRunner}
                        </span>
                      )}
                    </span>
                  ) : done ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleClearFinish(p);
                      }}
                      title="Zrušit zaznamenaný čas"
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-800/90 px-2 text-xs font-semibold text-slate-300 hover:bg-red-700 hover:text-white"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Zrušit
                    </button>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      {lapsDone > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUndoLap(p);
                          }}
                          title="Vrátit poslední kolo"
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-700 px-2 text-xs font-semibold text-slate-200 hover:bg-red-700"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          Kolo
                        </button>
                      )}
                      {heatOfRunner !== undefined && (
                        <span className="rounded bg-sky-700 px-1.5 py-0.5 text-xs font-bold text-white">
                          R{heatOfRunner}
                        </span>
                      )}
                      <span className="rounded bg-slate-700 px-1.5 py-0.5 text-xs font-bold text-slate-300">
                        Sk. {p.group}
                      </span>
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
                    <div className="mt-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-2xl font-black tabular-nums leading-none ${
                            finalLap ? 'text-red-300' : 'text-sky-300'
                          }`}
                        >
                          {lap}/{lapCount}
                        </span>
                        {finalLap && (
                          <span className="rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-black uppercase text-white">
                            Poslední kolo
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex gap-0.5" aria-hidden="true">
                        {Array.from({ length: lapCount }, (_, i) => (
                          <span
                            key={i}
                            className={`h-1.5 flex-1 rounded-full ${
                              i < lapsDone ? 'bg-sky-400' : i === lap - 1 ? (finalLap ? 'bg-red-400' : 'bg-sky-700') : 'bg-slate-600'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="mt-1 text-xs font-medium text-amber-300/90">
                        {elapsedMs <= 0
                          ? 'Spusťte stopky'
                          : finalLap
                            ? `Klepněte v cíli pro zápis ${formatRunSeconds(totalSec)}`
                            : 'Klepněte při průchodu kolem'}
                      </div>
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
