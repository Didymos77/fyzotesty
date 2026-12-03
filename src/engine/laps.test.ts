import { describe, expect, it } from 'vitest';
import {
  clampLapCount,
  clampLapState,
  currentLap,
  isOnFinalLap,
  MAX_LAP_COUNT,
  registerLapTap,
  undoLap,
  type LapState,
} from './laps';

describe('laps', () => {
  it('clamps lap count to a sane range', () => {
    expect(clampLapCount(0)).toBe(1);
    expect(clampLapCount(11)).toBe(11);
    expect(clampLapCount(999)).toBe(MAX_LAP_COUNT);
    expect(clampLapCount(NaN)).toBe(3);
  });

  it('walks through 3 laps: lap, final-lap warning, finish', () => {
    let s: LapState | undefined;
    expect(currentLap(s, 3)).toBe(1);

    let r = registerLapTap(s, 3, 60_000);
    expect(r.kind).toBe('lap');
    s = r.state;
    expect(currentLap(s, 3)).toBe(2);
    expect(isOnFinalLap(s, 3)).toBe(false);

    r = registerLapTap(s, 3, 130_000);
    expect(r.kind).toBe('final_lap');
    s = r.state;
    expect(currentLap(s, 3)).toBe(3);
    expect(isOnFinalLap(s, 3)).toBe(true);

    r = registerLapTap(s, 3, 200_000);
    expect(r.kind).toBe('finish');
    expect(r.state.completed).toBe(3);
  });

  it('single lap finishes on first tap', () => {
    expect(registerLapTap(undefined, 1, 5_000).kind).toBe('finish');
  });

  it('supports 11 indoor laps', () => {
    let s: LapState | undefined;
    const kinds: string[] = [];
    for (let i = 1; i <= 11; i++) {
      const r = registerLapTap(s, 11, i * 20_000);
      kinds.push(r.kind);
      s = r.state;
    }
    expect(kinds.filter((k) => k === 'lap')).toHaveLength(9);
    expect(kinds[9]).toBe('final_lap');
    expect(kinds[10]).toBe('finish');
  });

  it('ignores accidental double taps', () => {
    const first = registerLapTap(undefined, 3, 30_000);
    const second = registerLapTap(first.state, 3, 30_400);
    expect(second.kind).toBe('ignored');
    expect(second.state.completed).toBe(1);
  });

  it('undo and clamp keep state valid', () => {
    expect(undoLap({ completed: 0 }).completed).toBe(0);
    expect(undoLap({ completed: 2 }).completed).toBe(1);
    expect(clampLapState({ completed: 5 }, 3).completed).toBe(2);
    expect(clampLapState(undefined, 3).completed).toBe(0);
  });
});
