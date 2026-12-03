import type { LapState } from './laps';

/**
 * Wall-clock based group stopwatch. Time is derived from Date.now() anchors, so it keeps
 * counting correctly when iPadOS suspends the page (screen lock, app switch) and can be
 * restored after the stopwatch view was unmounted.
 */
export interface StopwatchSnapshot {
  /** Milliseconds accumulated before the current run segment started. */
  baseMs: number;
  /** Epoch ms when the current run segment started, or null when paused. */
  startedAtEpochMs: number | null;
  laps: Record<string, LapState>;
}

export const EMPTY_STOPWATCH: StopwatchSnapshot = { baseMs: 0, startedAtEpochMs: null, laps: {} };

export function stopwatchStorageKey(sessionId: string): string {
  return `fyzotesty.stopwatch.state.${sessionId}`;
}

export function heatsStorageKey(sessionId: string): string {
  return `fyzotesty.stopwatch.heats.${sessionId}`;
}

export function stopwatchElapsedMs(snapshot: StopwatchSnapshot, nowEpochMs: number): number {
  if (snapshot.startedAtEpochMs === null) return snapshot.baseMs;
  return Math.max(0, snapshot.baseMs + (nowEpochMs - snapshot.startedAtEpochMs));
}

export function isStopwatchRunning(snapshot: StopwatchSnapshot): boolean {
  return snapshot.startedAtEpochMs !== null;
}

export function startStopwatch(snapshot: StopwatchSnapshot, nowEpochMs: number): StopwatchSnapshot {
  if (snapshot.startedAtEpochMs !== null) return snapshot;
  return { ...snapshot, startedAtEpochMs: nowEpochMs };
}

export function pauseStopwatch(snapshot: StopwatchSnapshot, nowEpochMs: number): StopwatchSnapshot {
  if (snapshot.startedAtEpochMs === null) return snapshot;
  return {
    ...snapshot,
    baseMs: stopwatchElapsedMs(snapshot, nowEpochMs),
    startedAtEpochMs: null,
  };
}

/** True when there is anything an operator could lose by resetting or leaving. */
export function hasStopwatchActivity(snapshot: StopwatchSnapshot): boolean {
  return (
    snapshot.startedAtEpochMs !== null ||
    snapshot.baseMs > 0 ||
    Object.values(snapshot.laps).some((l) => l.completed > 0)
  );
}

export function sanitizeStopwatchSnapshot(raw: unknown, nowEpochMs: number): StopwatchSnapshot {
  if (!raw || typeof raw !== 'object') return EMPTY_STOPWATCH;
  const src = raw as Partial<StopwatchSnapshot>;
  const baseMs = Number.isFinite(src.baseMs) && (src.baseMs as number) > 0 ? (src.baseMs as number) : 0;
  const started =
    typeof src.startedAtEpochMs === 'number' &&
    Number.isFinite(src.startedAtEpochMs) &&
    src.startedAtEpochMs <= nowEpochMs
      ? src.startedAtEpochMs
      : null;
  const laps: Record<string, LapState> = {};
  if (src.laps && typeof src.laps === 'object') {
    for (const [id, state] of Object.entries(src.laps)) {
      const completed = Number((state as LapState | undefined)?.completed);
      if (Number.isInteger(completed) && completed >= 0) {
        const lastTapMs = Number((state as LapState).lastTapMs);
        laps[id] = Number.isFinite(lastTapMs)
          ? { completed, lastTapMs }
          : { completed };
      }
    }
  }
  return { baseMs, startedAtEpochMs: started, laps };
}

export function loadStopwatchSnapshot(sessionId: string, nowEpochMs: number): StopwatchSnapshot {
  try {
    const raw = window.localStorage.getItem(stopwatchStorageKey(sessionId));
    return sanitizeStopwatchSnapshot(raw ? JSON.parse(raw) : null, nowEpochMs);
  } catch {
    return EMPTY_STOPWATCH;
  }
}

export function saveStopwatchSnapshot(sessionId: string, snapshot: StopwatchSnapshot): void {
  try {
    if (hasStopwatchActivity(snapshot)) {
      window.localStorage.setItem(stopwatchStorageKey(sessionId), JSON.stringify(snapshot));
    } else {
      window.localStorage.removeItem(stopwatchStorageKey(sessionId));
    }
  } catch {
    // Storage may be unavailable; the stopwatch then only lives as long as the view.
  }
}

/** Reads whether the stopwatch of a session is currently running (for leave warnings). */
export function isStoredStopwatchRunning(sessionId: string, nowEpochMs: number): boolean {
  return isStopwatchRunning(loadStopwatchSnapshot(sessionId, nowEpochMs));
}
