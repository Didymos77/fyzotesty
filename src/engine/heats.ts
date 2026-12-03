export const MIN_HEAT_COUNT = 1;
export const MAX_HEAT_COUNT = 12;
export const DEFAULT_HEAT_COUNT = 2;

/** Active view of the runner list: every runner, or only one heat. */
export type HeatView = 'all' | number;

export type HeatAssignments = Record<string, number>;

export interface HeatState {
  heatCount: number;
  assignments: HeatAssignments;
}

export interface HeatRunner {
  id: string;
  hasTime: boolean;
}

export function clampHeatCount(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_HEAT_COUNT;
  return Math.min(MAX_HEAT_COUNT, Math.max(MIN_HEAT_COUNT, Math.round(n)));
}

/** Drops invalid entries and assignments pointing past the heat count. */
export function sanitizeHeatState(raw: unknown): HeatState {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<HeatState>;
  const heatCount = clampHeatCount(Number(src.heatCount ?? DEFAULT_HEAT_COUNT));
  const assignments: HeatAssignments = {};
  if (src.assignments && typeof src.assignments === 'object') {
    for (const [id, heat] of Object.entries(src.assignments)) {
      if (Number.isInteger(heat) && heat >= 1 && heat <= heatCount) assignments[id] = heat;
    }
  }
  return { heatCount, assignments };
}

/** Assigns a runner to a heat; assigning to the same heat again removes the assignment. */
export function toggleHeatAssignment(
  assignments: HeatAssignments,
  runnerId: string,
  heat: number,
): HeatAssignments {
  const next = { ...assignments };
  if (next[runnerId] === heat) {
    delete next[runnerId];
  } else {
    next[runnerId] = heat;
  }
  return next;
}

/** Removes the last heat and unassigns its runners. */
export function removeLastHeat(state: HeatState): HeatState {
  if (state.heatCount <= MIN_HEAT_COUNT) return state;
  const heatCount = state.heatCount - 1;
  return sanitizeHeatState({ heatCount, assignments: state.assignments });
}

export function addHeat(state: HeatState): HeatState {
  return { ...state, heatCount: clampHeatCount(state.heatCount + 1) };
}

export function filterRunners<T extends HeatRunner>(
  runners: T[],
  assignments: HeatAssignments,
  view: HeatView,
  onlyWithoutTime: boolean,
): T[] {
  return runners.filter((r) => {
    if (view !== 'all' && assignments[r.id] !== view) return false;
    if (onlyWithoutTime && r.hasTime) return false;
    return true;
  });
}

export function heatProgress(
  runners: HeatRunner[],
  assignments: HeatAssignments,
  view: HeatView,
): { done: number; total: number } {
  const inView = runners.filter((r) => view === 'all' || assignments[r.id] === view);
  return { done: inView.filter((r) => r.hasTime).length, total: inView.length };
}

export interface BibRunner {
  id: string;
  /** Number shown on the runner card (start number, or list order when unnumbered). */
  bib: number;
}

/** Assigns every runner whose bib lies in [from, to] to the heat; returns the new map and the count. */
export function assignBibRange(
  assignments: HeatAssignments,
  runners: BibRunner[],
  from: number,
  to: number,
  heat: number,
): { assignments: HeatAssignments; count: number } {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const next = { ...assignments };
  let count = 0;
  for (const r of runners) {
    if (r.bib >= lo && r.bib <= hi) {
      next[r.id] = heat;
      count++;
    }
  }
  return { assignments: next, count };
}
