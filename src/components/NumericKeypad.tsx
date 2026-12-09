import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  CornerDownLeft,
  Delete,
  Eraser,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
} from 'lucide-react';
import {
  calculateDisciplinePoints,
  elapsedMsToShuttleTenths,
  formatRunSeconds,
  formatShuttleTenths,
  parseRepsInput,
  parseRunInput,
  parseShuttleInput,
  SCORING_CONFIG,
} from '../engine/scoring';
import type { DisciplineId, GroupCode, Participant } from '../types/models';
import {
  isCountdownFinalTick,
  isCountdownMilestone,
  playBeep,
  playCountdownFinalTick,
  playCountdownMilestone,
  playTimerFinishChime,
  unlockAndBeep,
  unlockAudio,
} from '../utils/audio';

interface NumericKeypadProps {
  disciplineId: DisciplineId;
  participant: Participant;
  group: GroupCode;
  onSaveValue: (rawInteger: number) => void;
  onSaveDnsDnf: () => void;
  onClearPerformance: () => void;
  onOpenGroupStopwatch?: () => void;
}

function getInitialBuffer(disciplineId: DisciplineId, participant: Participant): string {
  const perf = participant.performances[disciplineId];
  if (!perf || perf.status === 'dns_dnf') return '';
  if (disciplineId === 'test_1' && 'tenthsSec' in perf) {
    return formatShuttleTenths(perf.tenthsSec);
  }
  if ((disciplineId === 'test_3' || disciplineId === 'test_4') && 'reps' in perf) {
    return String(perf.reps);
  }
  if (disciplineId === 'test_5' && 'totalSec' in perf) {
    return formatRunSeconds(perf.totalSec);
  }
  return '';
}

const CMT_TOTAL_SECONDS = 120;

export function NumericKeypad({
  disciplineId,
  participant,
  group,
  onSaveValue,
  onSaveDnsDnf,
  onClearPerformance,
  onOpenGroupStopwatch,
}: NumericKeypadProps) {
  const [buffer, setBuffer] = useState(() => getInitialBuffer(disciplineId, participant));
  const [cmtSecondsLeft, setCmtSecondsLeft] = useState(CMT_TOTAL_SECONDS);
  const [cmtRunning, setCmtRunning] = useState(false);
  const cmtEndAtRef = useRef(0);
  const cmtLastShownRef = useRef(CMT_TOTAL_SECONDS);
  const cmtRemainingMsRef = useRef(CMT_TOTAL_SECONDS * 1000);

  // Individual shuttle (čl. běh) stopwatch for the currently selected athlete — wall-clock Date.now().
  const [shuttleRunning, setShuttleRunning] = useState(false);
  const [shuttleTenths, setShuttleTenths] = useState(0);
  const shuttleBaseMsRef = useRef(0);
  const shuttleStartedAtRef = useRef<number | null>(null);

  const resetShuttleStopwatch = () => {
    setShuttleRunning(false);
    shuttleBaseMsRef.current = 0;
    shuttleStartedAtRef.current = null;
    setShuttleTenths(0);
  };

  const shuttleElapsedMs = (nowEpochMs: number): number => {
    const started = shuttleStartedAtRef.current;
    if (started === null) return shuttleBaseMsRef.current;
    return Math.max(0, shuttleBaseMsRef.current + (nowEpochMs - started));
  };

  // Sync buffer whenever active participant or discipline changes; reset per-athlete shuttle timer.
  useEffect(() => {
    setBuffer(getInitialBuffer(disciplineId, participant));
    resetShuttleStopwatch();
  }, [participant.id, disciplineId, participant.updatedAt]);

  // CMT 2-minute countdown driven by the wall clock (Date.now), so a sleeping iPad cannot slow it down.
  useEffect(() => {
    if (!cmtRunning) return;
    cmtEndAtRef.current = Date.now() + cmtRemainingMsRef.current;
    cmtLastShownRef.current = Math.ceil(cmtRemainingMsRef.current / 1000);

    const tick = () => {
      const remainingMs = Math.max(0, cmtEndAtRef.current - Date.now());
      cmtRemainingMsRef.current = remainingMs;
      const remaining = Math.ceil(remainingMs / 1000);
      if (remaining === cmtLastShownRef.current) return;
      cmtLastShownRef.current = remaining;
      // Audio must stay outside setState updaters (Safari + React batching).
      setCmtSecondsLeft(remaining);
      if (remaining <= 0) {
        cmtRemainingMsRef.current = 0;
        setCmtRunning(false);
        playTimerFinishChime();
      } else if (isCountdownMilestone(remaining)) {
        playCountdownMilestone();
      } else if (isCountdownFinalTick(remaining)) {
        playCountdownFinalTick();
      }
    };

    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      cmtRemainingMsRef.current = Math.max(0, cmtEndAtRef.current - Date.now());
    };
  }, [cmtRunning]);

  // Shuttle stopwatch ticks from Date.now anchors (same idea as CMT / hromadné stopky).
  useEffect(() => {
    if (!shuttleRunning || disciplineId !== 'test_1') return;
    const tick = () => {
      setShuttleTenths(elapsedMsToShuttleTenths(shuttleElapsedMs(Date.now())));
    };
    tick();
    const id = window.setInterval(tick, 50);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [shuttleRunning, disciplineId]);

  const resetCmt = () => {
    setCmtRunning(false);
    cmtRemainingMsRef.current = CMT_TOTAL_SECONDS * 1000;
    cmtLastShownRef.current = CMT_TOTAL_SECONDS;
    setCmtSecondsLeft(CMT_TOTAL_SECONDS);
  };

  const startShuttleStopwatch = () => {
    if (shuttleStartedAtRef.current !== null) return;
    unlockAndBeep(880, 100, 0.3);
    shuttleStartedAtRef.current = Date.now();
    setShuttleRunning(true);
  };

  /** Stop measuring and write rounded tenths into the keypad buffer for this athlete. */
  const stopShuttleStopwatch = () => {
    const now = Date.now();
    const elapsed = shuttleElapsedMs(now);
    shuttleBaseMsRef.current = elapsed;
    shuttleStartedAtRef.current = null;
    setShuttleRunning(false);
    const tenths = elapsedMsToShuttleTenths(elapsed);
    setShuttleTenths(tenths);
    if (tenths > 0) {
      setBuffer(formatShuttleTenths(tenths));
      playBeep(660, 120, 0.22);
    }
  };

  const parseCurrent = (): number | null => {
    if (!buffer.trim()) return null;
    if (disciplineId === 'test_1') return parseShuttleInput(buffer);
    if (disciplineId === 'test_3' || disciplineId === 'test_4') return parseRepsInput(buffer);
    if (disciplineId === 'test_5') return parseRunInput(buffer);
    return null;
  };

  const parsedValue = parseCurrent();
  const livePoints =
    parsedValue !== null ? calculateDisciplinePoints(disciplineId, parsedValue) : null;

  const minPerTest = SCORING_CONFIG.groups[group].minPerTest;
  const meetsMin = livePoints === null || minPerTest === null || livePoints >= minPerTest;

  const formattedPreview = (): string => {
    if (parsedValue === null) {
      if (buffer.trim()) return 'Neplatný tvar';
      if (participant.performances[disciplineId]?.status === 'dns_dnf') return 'DNS / DNF (0 b.)';
      return '—';
    }
    if (disciplineId === 'test_1') return `${formatShuttleTenths(parsedValue)} s`;
    if (disciplineId === 'test_5') return formatRunSeconds(parsedValue);
    return `${parsedValue} opak.`;
  };

  const appendKey = (key: string) => {
    // First keypad tap unlocks Web Audio for later CMT timer beeps (iPad Safari).
    void unlockAudio();
    setBuffer((prev) => {
      if (key === ',' && disciplineId === 'test_1') {
        if (prev.includes(',') || prev.includes('.')) return prev;
        return prev ? `${prev},` : '0,';
      }
      if (key === ':' && disciplineId === 'test_5') {
        if (prev.includes(':')) return prev;
        return prev ? `${prev}:` : '3:';
      }
      if (!/^\d$/.test(key)) return prev;

      if (disciplineId === 'test_1') {
        if (prev.includes(',') && prev.split(',')[1].length >= 1) return prev;
        if (!prev.includes(',') && prev.length >= 3) return prev;
        return prev + key;
      }
      if (disciplineId === 'test_5') {
        // Strip colon and reformat nicely when 3 or 4 digits typed
        const digits = prev.replace(':', '') + key;
        if (digits.length > 4) return prev;
        if (digits.length === 3) return `${digits[0]}:${digits.slice(1)}`;
        if (digits.length === 4) return `${digits.slice(0, 2)}:${digits.slice(2)}`;
        return digits;
      }
      // Reps
      if (prev.length >= 3) return prev;
      return prev === '0' ? key : prev + key;
    });
  };

  const handleBackspace = () => {
    setBuffer((prev) => {
      if (!prev) return '';
      if (disciplineId === 'test_5' && prev.includes(':')) {
        const digits = prev.replace(':', '').slice(0, -1);
        if (digits.length === 3) return `${digits[0]}:${digits.slice(1)}`;
        return digits;
      }
      return prev.slice(0, -1);
    });
  };

  const handleIncrementRep = () => {
    void unlockAudio();
    const current = parseRepsInput(buffer) ?? 0;
    setBuffer(String(Math.min(999, current + 1)));
  };

  const handleCommit = () => {
    if (parsedValue === null) return;
    onSaveValue(parsedValue);
  };

  // Support hardware keyboard on iPad / desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT') &&
        target.getAttribute('data-keypad-display') !== 'true'
      ) {
        return;
      }
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        appendKey(e.key);
      } else if ((e.key === ',' || e.key === '.') && disciplineId === 'test_1') {
        e.preventDefault();
        appendKey(',');
      } else if (e.key === ':' && disciplineId === 'test_5') {
        e.preventDefault();
        appendKey(':');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleCommit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setBuffer('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const hintText =
    disciplineId === 'test_1'
      ? 'Zadejte např. 108 nebo 10,8 → 10,8 s'
      : disciplineId === 'test_5'
        ? 'Zadejte např. 359 → 3:59 (sekundy 00–59)'
        : 'Zadejte počet opakování nebo klepejte +1';

  const specialKey =
    disciplineId === 'test_1'
      ? { label: ',', value: ',' }
      : disciplineId === 'test_5'
        ? { label: ':', value: ':' }
        : { label: '+1', value: '+1' };
  const plusOneOnRight = specialKey.value === '+1';

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 [@media(max-height:820px)]:gap-1.5">
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain [@media(max-height:820px)]:gap-1.5">
      {/* Live input display + instant score */}
      <div className="shrink-0 rounded-2xl border-2 border-slate-200 bg-slate-50 p-3 [@media(max-height:820px)]:rounded-xl [@media(max-height:820px)]:px-3 [@media(max-height:820px)]:py-1.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {SCORING_CONFIG.disciplines[disciplineId].label}
            </div>
            <input
              type="text"
              readOnly
              inputMode="none"
              data-keypad-display="true"
              value={buffer}
              placeholder={
                disciplineId === 'test_1'
                  ? '10,8'
                  : disciplineId === 'test_5'
                    ? '3:59'
                    : '0'
              }
              aria-label="Zadaný výkon"
              className="mt-0.5 w-full bg-transparent text-4xl [@media(max-height:820px)]:text-3xl [@media(max-height:820px)]:leading-9 font-black tracking-tight text-slate-900 tabular-nums focus:outline-none placeholder:text-slate-300"
            />
            <div className="mt-1 text-xs text-slate-500 [@media(max-height:820px)]:hidden">{hintText}</div>
          </div>

          <div className="shrink-0 text-right">
            <div className="text-xs font-semibold uppercase text-slate-500">Náhled / body</div>
            <div className="text-base [@media(max-height:820px)]:text-sm font-bold text-slate-700 tabular-nums">
              {formattedPreview()}
            </div>
            {livePoints !== null && (
              <div
                className={`mt-1 inline-flex items-center rounded-xl px-3 py-1 text-xl [@media(max-height:820px)]:py-0 [@media(max-height:820px)]:text-lg font-black tabular-nums ${
                  meetsMin
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-red-100 text-red-800 border border-red-300'
                }`}
              >
                {livePoints} b.
                {!meetsMin && minPerTest !== null && (
                  <span className="ml-1.5 text-xs font-bold">(min {minPerTest})</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Discipline-specific quick helpers */}
        {disciplineId === 'test_1' && (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-3 [@media(max-height:820px)]:mt-1.5 [@media(max-height:820px)]:pt-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <Timer className="h-5 w-5 shrink-0 text-emerald-700" />
              <span className="text-xs font-bold uppercase text-slate-600">
                <span className="[@media(max-height:820px)]:hidden">Stopky označeného</span>
                <span className="hidden [@media(max-height:820px)]:inline">Stopky</span>
              </span>
              <span
                className={`rounded-lg px-2.5 py-1 text-lg [@media(max-height:820px)]:py-0 font-black tabular-nums ${
                  shuttleRunning
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : 'bg-white text-slate-900 border border-slate-200'
                }`}
                aria-live="polite"
              >
                {formatShuttleTenths(shuttleTenths)} s
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {shuttleRunning ? (
                <button
                  type="button"
                  onClick={stopShuttleStopwatch}
                  className="inline-flex h-10 [@media(max-height:820px)]:h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-sm font-bold text-white hover:bg-amber-700 active:scale-95 transition"
                >
                  <Pause className="h-4 w-4" />
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startShuttleStopwatch}
                  className="inline-flex h-10 [@media(max-height:820px)]:h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-sm font-bold text-white hover:bg-emerald-800 active:scale-95 transition"
                >
                  <Play className="h-4 w-4" />
                  {shuttleTenths > 0 ? 'Pokračovat' : 'Start'}
                </button>
              )}
              <button
                type="button"
                onClick={resetShuttleStopwatch}
                className="inline-flex h-10 w-10 [@media(max-height:820px)]:h-9 [@media(max-height:820px)]:w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                title="Vynulovat stopky čl. běhu"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {disciplineId === 'test_4' && (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-3 [@media(max-height:820px)]:mt-1.5 [@media(max-height:820px)]:pt-1.5">
            <div className="flex items-center gap-2">
              <Timer className="h-5 w-5 text-blue-700" />
              <span className="text-xs font-bold uppercase text-slate-600">Odpočet CMT 2:00</span>
              <span
                className={`rounded-lg px-2.5 py-1 text-lg [@media(max-height:820px)]:py-0 font-black tabular-nums ${
                  cmtSecondsLeft <= 10
                    ? 'bg-red-100 text-red-700'
                    : 'bg-white text-slate-900 border border-slate-200'
                }`}
              >
                {formatRunSeconds(cmtSecondsLeft)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  // Unlock + priming beep on Start (iPad Safari); timer beeps then work from setInterval.
                  unlockAndBeep(cmtRunning ? 620 : 880, 120, 0.32);
                  if (cmtSecondsLeft === 0) resetCmt();
                  setCmtRunning((r) => !r);
                }}
                className={`inline-flex h-10 [@media(max-height:820px)]:h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold text-white transition ${
                  cmtRunning ? 'bg-amber-600 hover:bg-amber-700' : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {cmtRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {cmtRunning ? 'Pauza' : 'Start'}
              </button>
              <button
                type="button"
                onClick={resetCmt}
                className="inline-flex h-10 w-10 [@media(max-height:820px)]:h-9 [@media(max-height:820px)]:w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                title="Resetovat odpočet 2:00"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {disciplineId === 'test_5' && onOpenGroupStopwatch && (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-3 [@media(max-height:820px)]:mt-1.5 [@media(max-height:820px)]:pt-1.5">
            <span className="text-xs text-slate-600">
              <span className="[@media(max-height:820px)]:hidden">Běží skupina najednou? Použijte hromadné stopky a klepejte na dobíhající čísla.</span>
              <span className="hidden [@media(max-height:820px)]:inline">Běží skupina najednou?</span>
            </span>
            <button
              type="button"
              onClick={() => {
                void unlockAudio();
                onOpenGroupStopwatch();
              }}
              className="inline-flex h-10 [@media(max-height:820px)]:h-9 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 text-sm font-bold text-white hover:bg-indigo-800 active:scale-95 transition"
            >
              <Timer className="h-4 w-4" />
              Hromadné stopky
            </button>
          </div>
        )}
      </div>

      {/* Large Touch Numeric Keypad (iPad friendly >= 56px tall keys) */}
      <div className="grid min-h-[calc(4*2.5rem+3*0.375rem)] max-h-[19rem] flex-1 grid-cols-3 grid-rows-[repeat(4,minmax(2.5rem,1fr))] gap-2 [@media(max-height:820px)]:gap-1.5">
        {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => appendKey(digit)}
            className="h-full rounded-xl border border-slate-300 bg-white text-2xl font-bold text-slate-900 shadow-xs hover:bg-slate-50 active:scale-95 active:bg-blue-50 transition tabular-nums"
          >
            {digit}
          </button>
        ))}

        {/* Bottom row: for kliky/CMT put +1 on the right edge (thumb); otherwise special key stays left. */}
        {plusOneOnRight ? (
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Smazat poslední znak"
            className="flex h-full items-center justify-center rounded-xl border border-slate-300 bg-slate-100 text-slate-800 shadow-xs hover:bg-slate-200 active:scale-95 transition"
          >
            <Delete className="h-6 w-6" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => appendKey(specialKey.value)}
            className="h-full rounded-xl border border-slate-300 bg-slate-100 text-xl font-bold text-slate-800 shadow-xs hover:bg-slate-200 active:scale-95 transition"
          >
            {specialKey.label}
          </button>
        )}

        <button
          type="button"
          onClick={() => appendKey('0')}
          className="h-full rounded-xl border border-slate-300 bg-white text-2xl font-bold text-slate-900 shadow-xs hover:bg-slate-50 active:scale-95 active:bg-blue-50 transition tabular-nums"
        >
          0
        </button>

        {plusOneOnRight ? (
          <button
            type="button"
            onClick={handleIncrementRep}
            className="h-full rounded-xl border border-blue-300 bg-blue-50 text-xl font-bold text-blue-900 shadow-xs hover:bg-blue-100 active:scale-95 transition"
          >
            <span className="inline-flex items-center gap-1">
              <Plus className="h-5 w-5" /> 1
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Smazat poslední znak"
            className="flex h-full items-center justify-center rounded-xl border border-slate-300 bg-slate-100 text-slate-800 shadow-xs hover:bg-slate-200 active:scale-95 transition"
          >
            <Delete className="h-6 w-6" />
          </button>
        )}
      </div>

     </div>

      {/* Primary & Secondary Action Buttons – always pinned inside the visible area */}
      <div className="grid shrink-0 grid-cols-12 gap-2 border-t border-slate-100 pt-2 [@media(max-height:820px)]:gap-1.5 [@media(max-height:820px)]:pt-1.5">
        <button
          type="button"
          onClick={onSaveDnsDnf}
          className="col-span-6 @md:col-span-3 inline-flex h-12 [@media(max-height:820px)]:h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-red-300 bg-red-50 px-2 text-[13px] font-bold text-red-800 hover:bg-red-100 active:scale-95 transition"
        >
          <Ban className="h-4 w-4" />
          DNS / DNF (0 b.)
        </button>

        <button
          type="button"
          onClick={() => {
            setBuffer('');
            onClearPerformance();
          }}
          className="col-span-6 @md:col-span-3 inline-flex h-12 [@media(max-height:820px)]:h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 active:scale-95 transition"
        >
          <Eraser className="h-4 w-4" />
          Vymazat
        </button>

        <button
          type="button"
          disabled={parsedValue === null}
          onClick={handleCommit}
          className="col-span-12 @md:col-span-6 @md:order-2 order-first inline-flex h-14 [@media(max-height:820px)]:h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-base font-black text-white shadow-md hover:bg-emerald-800 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 transition"
        >
          POTVRDIT A DALŠÍ
          <CornerDownLeft className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
