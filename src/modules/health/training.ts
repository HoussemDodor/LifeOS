import { addDays } from "@/modules/habits/streak";
import { weekPlan, type Weekday, type Workout } from "./schedule";

/** What a logged workout needs for the week view (a subset of the stored row). */
export interface Logged {
  id: string;
  day: string; // Amsterdam YYYY-MM-DD
  title: string;
}

export type DayState = "done" | "missed" | "today" | "upcoming" | "rest" | "extra";

export interface WeekDay<T extends Logged = Logged> {
  day: Weekday;
  ymd: string;
  planned: Workout | null;
  logged: T[];
  state: DayState;
}

/** Monday of the week that holds `ymd`. */
export function mondayOf(ymd: string): string {
  const dow = (new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
  return addDays(ymd, -dow);
}

/** This week against the gym schedule, Monday first. */
export function weekStatus<T extends Logged>(logged: T[], today: string): WeekDay<T>[] {
  const monday = mondayOf(today);
  return weekPlan().map(({ day, workout }, i) => {
    const ymd = addDays(monday, i);
    const mine = logged.filter((w) => w.day === ymd);
    let state: DayState;
    if (mine.length) state = workout ? "done" : "extra";
    else if (!workout) state = "rest";
    else if (ymd < today) state = "missed";
    else if (ymd === today) state = "today";
    else state = "upcoming";
    return { day, ymd, planned: workout, logged: mine, state };
  });
}

/** Training days in a week: distinct days with a workout (a swapped day still counts). */
export const sessionsIn = (logged: Logged[], monday: string) =>
  new Set(logged.filter((w) => w.day >= monday && w.day < addDays(monday, 7)).map((w) => w.day)).size;

export const plannedPerWeek = () => weekPlan().filter((p) => p.workout).length;

/**
 * Weeks in a row with every planned session done. The current week counts
 * once it is complete; until then the streak runs to last week.
 */
export function weeksOnPlan(logged: Logged[], today: string): number {
  const target = plannedPerWeek();
  if (!target) return 0;
  let monday = mondayOf(today);
  let n = 0;
  if (sessionsIn(logged, monday) >= target) n++;
  for (;;) {
    monday = addDays(monday, -7);
    if (sessionsIn(logged, monday) >= target) n++;
    else break;
    if (n > 520) break;
  }
  return n;
}
