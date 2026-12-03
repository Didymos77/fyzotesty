export const MIN_LAP_COUNT = 1;
export const MAX_LAP_COUNT = 30;
export const DEFAULT_LAP_COUNT = 3;
/** Ignores accidental double taps on the same bib (shared-clock milliseconds). */
export const MIN_LAP_GAP_MS = 1500;

export interface LapState {
  /** Number of laps already registered (0 = still running lap 1). */
  completed: number;
  /** Shared-clock time (ms) of the last accepted tap, if any. */
  lastTapMs?: number;
}

export type LapTapResult =
  | { kind: 'ignored'; state: LapState }
  | { kind: 'lap'; state: LapState }
  | { kind: 'final_lap'; state: LapState }
  | { kind: 'finish'; state: LapState };

export function clampLapCount(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LAP_COUNT;
  return Math.min(MAX_LAP_COUNT, Math.max(MIN_LAP_COUNT, Math.round(value)));
}

/** Lap the athlete is currently running (1-based), capped at lapCount. */
export function currentLap(state: LapState | undefined, lapCount: number): number {
  const completed = state?.completed ?? 0;
  return Math.min(lapCount, completed + 1);
}

export function isOnFinalLap(state: LapState | undefined, lapCount: number): boolean {
  return currentLap(state, lapCount) >= lapCount;
}

/**
 * Registers a bib tap. Taps before the last lap advance the lap counter;
 * the tap on the final lap is the finish (caller records the shared-clock time).
 */
export function registerLapTap(
  state: LapState | undefined,
  lapCount: number,
  nowMs: number,
): LapTapResult {
  const current: LapState = { completed: state?.completed ?? 0, lastTapMs: state?.lastTapMs };
  if (current.lastTapMs !== undefined && nowMs - current.lastTapMs < MIN_LAP_GAP_MS) {
    return { kind: 'ignored', state: current };
  }
  if (isOnFinalLap(current, lapCount)) {
    return { kind: 'finish', state: { completed: lapCount, lastTapMs: nowMs } };
  }
  const next: LapState = { completed: current.completed + 1, lastTapMs: nowMs };
  return { kind: isOnFinalLap(next, lapCount) ? 'final_lap' : 'lap', state: next };
}

/** Takes back the last registered lap (operator mistake). */
export function undoLap(state: LapState | undefined): LapState {
  return { completed: Math.max(0, (state?.completed ?? 0) - 1) };
}

/** After lap count changes, keep unfinished athletes on a valid lap (never past the last one). */
export function clampLapState(state: LapState | undefined, lapCount: number): LapState {
  return { ...state, completed: Math.min(state?.completed ?? 0, lapCount - 1) };
}
