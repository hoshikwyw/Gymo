import type { Exercise, WorkoutLog } from '../data/types';

/** Exercises you add weight to. Cardio and core work (treadmill, plank) are timed, not weighed. */
export const isWeighted = (ex?: Pick<Exercise, 'muscle'>) => !!ex && ex.muscle !== 'cardio' && ex.muscle !== 'core';

export interface LiftStats {
  best: number;
  bestAt: string;
  last: number;
  lastAt: string;
  /** Oldest first, one point per workout. */
  history: { date: string; value: number }[];
}

/** Best, latest and history of every lift the member has logged a weight for. */
export function liftStats(logs: WorkoutLog[]): Map<string, LiftStats> {
  const stats = new Map<string, LiftStats>();
  const oldestFirst = [...logs].sort((a, b) => a.doneAt.localeCompare(b.doneAt));
  for (const log of oldestFirst) {
    for (const [exerciseId, kg] of Object.entries(log.weights ?? {})) {
      const s = stats.get(exerciseId);
      if (!s) {
        stats.set(exerciseId, { best: kg, bestAt: log.doneAt, last: kg, lastAt: log.doneAt, history: [{ date: log.doneAt, value: kg }] });
        continue;
      }
      if (kg > s.best) Object.assign(s, { best: kg, bestAt: log.doneAt });
      Object.assign(s, { last: kg, lastAt: log.doneAt });
      s.history.push({ date: log.doneAt, value: kg });
    }
  }
  return stats;
}

/** Lifts in `weights` heavier than ever before. A first-ever weight is a start, not a record. */
export const newBests = (stats: Map<string, LiftStats>, weights: Record<string, number>) =>
  Object.entries(weights).filter(([id, kg]) => {
    const s = stats.get(id);
    return s !== undefined && kg > s.best;
  });

/** "37.5" or "40": no trailing ".0". */
export const formatKg = (kg: number) => String(Math.round(kg * 10) / 10);

/** Reads a typed weight: accepts "37,5" too, rounds to one decimal place; undefined if not a real weight. */
export function parseKg(text: string): number | undefined {
  const kg = Math.round(Number(text.trim().replace(',', '.')) * 10) / 10;
  return Number.isFinite(kg) && kg >= 0.5 && kg <= 500 ? kg : undefined;
}
