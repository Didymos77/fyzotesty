import { describe, expect, it } from 'vitest';
import {
  EMPTY_STOPWATCH,
  hasStopwatchActivity,
  pauseStopwatch,
  sanitizeStopwatchSnapshot,
  startStopwatch,
  stopwatchElapsedMs,
} from './stopwatch';

describe('wall-clock stopwatch', () => {
  it('counts elapsed time from Date.now anchors, including across a long suspension', () => {
    const started = startStopwatch(EMPTY_STOPWATCH, 1_000);
    expect(stopwatchElapsedMs(started, 4_500)).toBe(3_500);
    // iPad slept for 90 s: elapsed still reflects wall clock.
    expect(stopwatchElapsedMs(started, 94_500)).toBe(93_500);
  });

  it('pauses, keeps accumulated time and resumes', () => {
    const running = startStopwatch(EMPTY_STOPWATCH, 0);
    const paused = pauseStopwatch(running, 5_000);
    expect(paused.baseMs).toBe(5_000);
    expect(stopwatchElapsedMs(paused, 60_000)).toBe(5_000);
    const resumed = startStopwatch(paused, 10_000);
    expect(stopwatchElapsedMs(resumed, 12_000)).toBe(7_000);
  });

  it('detects activity worth protecting', () => {
    expect(hasStopwatchActivity(EMPTY_STOPWATCH)).toBe(false);
    expect(hasStopwatchActivity(startStopwatch(EMPTY_STOPWATCH, 1))).toBe(true);
    expect(hasStopwatchActivity({ ...EMPTY_STOPWATCH, laps: { a: { completed: 1 } } })).toBe(true);
  });

  it('sanitizes corrupted stored state', () => {
    expect(sanitizeStopwatchSnapshot('x', 10)).toEqual(EMPTY_STOPWATCH);
    const s = sanitizeStopwatchSnapshot(
      { baseMs: -5, startedAtEpochMs: 99_999, laps: { a: { completed: 2, lastTapMs: 40 }, b: { completed: -1 } } },
      1_000,
    );
    expect(s.baseMs).toBe(0);
    expect(s.startedAtEpochMs).toBeNull();
    expect(s.laps).toEqual({ a: { completed: 2, lastTapMs: 40 } });
  });
});
