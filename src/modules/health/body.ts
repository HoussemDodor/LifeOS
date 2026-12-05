import { addDays } from "@/modules/habits/streak";

/** One day from Apple Health (see apple.ts). */
export interface BodyDay {
  day: string;
  steps: number | null;
  weight_kg: number | null;
  calories_kcal: number | null;
}

/**
 * The days of a week that count: Monday up to yesterday for the running week
 * (today isn't finished yet), all seven for a past week.
 */
export function countedDays(monday: string, today: string): string[] {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return days.filter((d) => d < today);
}

const avg = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);

/** Average steps over the counted days that have data. */
export function stepsWeek(days: BodyDay[], monday: string, today: string) {
  const want = new Set(countedDays(monday, today));
  const v = days.filter((d) => want.has(d.day) && d.steps !== null).map((d) => d.steps!);
  return { average: avg(v), days: v.length };
}

/**
 * The weekly calorie budget: daily target × days logged, so one big day is
 * paid back by the others. Never a daily pass/fail.
 */
export function caloriesWeek(days: BodyDay[], monday: string, today: string, dailyTarget: number | null) {
  const counted = countedDays(monday, today);
  const want = new Set(counted);
  const logged = days.filter((d) => want.has(d.day) && d.calories_kcal !== null);
  const eaten = logged.reduce((s, d) => s + d.calories_kcal!, 0);
  const budget = dailyTarget ? dailyTarget * logged.length : null;
  // Within budget, and logged on (nearly) every day so far: one unlogged day is allowed.
  const enoughLogged = counted.length > 0 && logged.length >= Math.max(1, counted.length - 1);
  return {
    eaten,
    budget,
    logged: logged.length,
    counted: counted.length,
    within: budget !== null && enoughLogged && eaten <= budget,
  };
}

/** Average weight over the 7 days ending `end`, and the 7 days before that. */
export function weightTrend(days: BodyDay[], end: string) {
  const window = (to: string) => {
    const from = addDays(to, -6);
    return avg(days.filter((d) => d.day >= from && d.day <= to && d.weight_kg !== null).map((d) => d.weight_kg!));
  };
  const now = window(end);
  const before = window(addDays(end, -7));
  const latest = days.find((d) => d.weight_kg !== null) ?? null; // days are newest first
  return { average: now, previous: before, change: now !== null && before !== null ? now - before : null, latest };
}
