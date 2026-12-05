import { addDays } from "@/modules/habits/streak";
import { mondayOf } from "@/modules/health/training";

/**
 * The goal year runs in 12-week cycles plus a review week (13 weeks each).
 * Cycle 1 starts Monday 4 January 2027.
 */
export const CYCLE_ONE = "2027-01-04";
export const CYCLE_WEEKS = 12;
const CYCLE_DAYS = 13 * 7;

export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export interface CycleInfo {
  /** 0 = before cycle 1 (warm-up). */
  cycle: number;
  start: string;
  /** Last day of week 12 (a Sunday). */
  end: string;
  /** 1–12 inside the cycle, 13 = review week, 0 = warm-up. */
  week: number;
  /** Days until cycle 1 starts (warm-up only). */
  startsIn: number;
}

export const cycleStart = (n: number) => addDays(CYCLE_ONE, (n - 1) * CYCLE_DAYS);
export const cycleEnd = (n: number) => addDays(cycleStart(n), CYCLE_WEEKS * 7 - 1);

export function cycleOf(today: string): CycleInfo {
  const d = daysBetween(CYCLE_ONE, today);
  if (d < 0) return { cycle: 0, start: CYCLE_ONE, end: cycleEnd(1), week: 0, startsIn: -d };
  const n = Math.floor(d / CYCLE_DAYS) + 1;
  const week = Math.floor((d % CYCLE_DAYS) / 7) + 1;
  return { cycle: n, start: cycleStart(n), end: cycleEnd(n), week, startsIn: 0 };
}

/** The Mondays of a cycle's 12 weeks. */
export const cycleMondays = (n: number) => Array.from({ length: CYCLE_WEEKS }, (_, i) => addDays(cycleStart(n), i * 7));

/** The cycle a week belongs to (warm-up weeks count as cycle 1 for which measures apply). */
export const measureCycleFor = (monday: string) => Math.max(1, cycleOf(monday).cycle);

export const monthStart = (ymd: string) => `${ymd.slice(0, 7)}-01`;
export { mondayOf };
