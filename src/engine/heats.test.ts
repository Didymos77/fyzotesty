import { describe, expect, it } from 'vitest';
import {
  addHeat,
  clampHeatCount,
  filterRunners,
  heatProgress,
  MAX_HEAT_COUNT,
  removeLastHeat,
  sanitizeHeatState,
  toggleHeatAssignment,
} from './heats';

const runners = [
  { id: 'a', hasTime: true },
  { id: 'b', hasTime: false },
  { id: 'c', hasTime: false },
  { id: 'd', hasTime: true },
];
const assignments = { a: 1, b: 1, c: 2 };

describe('heats', () => {
  it('clamps heat count', () => {
    expect(clampHeatCount(0)).toBe(1);
    expect(clampHeatCount(99)).toBe(MAX_HEAT_COUNT);
    expect(clampHeatCount(NaN)).toBe(2);
  });

  it('toggles assignment and reassigns between heats', () => {
    const one = toggleHeatAssignment({}, 'a', 1);
    expect(one).toEqual({ a: 1 });
    expect(toggleHeatAssignment(one, 'a', 2)).toEqual({ a: 2 });
    expect(toggleHeatAssignment(one, 'a', 1)).toEqual({});
  });

  it('filters by heat', () => {
    expect(filterRunners(runners, assignments, 1, false).map((r) => r.id)).toEqual(['a', 'b']);
    expect(filterRunners(runners, assignments, 3, false)).toEqual([]);
    expect(filterRunners(runners, assignments, 'all', false)).toHaveLength(4);
  });

  it('filters runners without a saved time, alone and combined with a heat', () => {
    expect(filterRunners(runners, assignments, 'all', true).map((r) => r.id)).toEqual(['b', 'c']);
    expect(filterRunners(runners, assignments, 1, true).map((r) => r.id)).toEqual(['b']);
  });

  it('reports heat progress', () => {
    expect(heatProgress(runners, assignments, 1)).toEqual({ done: 1, total: 2 });
    expect(heatProgress(runners, assignments, 'all')).toEqual({ done: 2, total: 4 });
  });

  it('removing the last heat unassigns its runners', () => {
    const next = removeLastHeat({ heatCount: 2, assignments });
    expect(next).toEqual({ heatCount: 1, assignments: { a: 1, b: 1 } });
    expect(removeLastHeat(next)).toBe(next);
    expect(addHeat(next).heatCount).toBe(2);
  });

  it('sanitizes stored state', () => {
    expect(sanitizeHeatState(null)).toEqual({ heatCount: 2, assignments: {} });
    expect(
      sanitizeHeatState({ heatCount: 3, assignments: { a: 1, b: 4, c: 'x', d: 0 } }),
    ).toEqual({ heatCount: 3, assignments: { a: 1 } });
  });
});
