import { describe, expect, it } from 'vitest';
import { COUNTDOWN_MILESTONES_SEC, isCountdownMilestone } from './audio';

describe('countdown milestones', () => {
  it('beeps at 1:00, 0:30 and 0:15 remaining only', () => {
    expect([...COUNTDOWN_MILESTONES_SEC]).toEqual([60, 30, 15]);
    for (let s = 0; s <= 120; s++) {
      expect(isCountdownMilestone(s)).toBe(s === 60 || s === 30 || s === 15);
    }
  });
});
