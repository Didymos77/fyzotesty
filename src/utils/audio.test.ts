import { describe, expect, it } from 'vitest';
import {
  COUNTDOWN_FINAL_TICKS_SEC,
  COUNTDOWN_MILESTONES_SEC,
  isCountdownFinalTick,
  isCountdownMilestone,
} from './audio';

describe('countdown milestones', () => {
  it('double-beeps at 1:00, 0:30 and 0:15 remaining', () => {
    expect([...COUNTDOWN_MILESTONES_SEC]).toEqual([60, 30, 15]);
    for (let s = 0; s <= 120; s++) {
      expect(isCountdownMilestone(s)).toBe(s === 60 || s === 30 || s === 15);
    }
  });

  it('ticks every second from 0:05 through 0:01 (no legacy 0:10 beep)', () => {
    expect([...COUNTDOWN_FINAL_TICKS_SEC]).toEqual([5, 4, 3, 2, 1]);
    for (let s = 0; s <= 120; s++) {
      expect(isCountdownFinalTick(s)).toBe(s >= 1 && s <= 5);
    }
    expect(isCountdownFinalTick(10)).toBe(false);
    expect(isCountdownMilestone(5)).toBe(false);
  });
});
