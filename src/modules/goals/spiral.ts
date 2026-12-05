import "server-only";
import { db, hasDatabase } from "@/lib/supabase";
import { addDays } from "@/modules/habits/streak";
import { getCalorieTarget } from "@/modules/health/apple";
import { getTraining } from "@/modules/health/data";
import { weekPlan, WEEKDAYS } from "@/modules/health/schedule";

/**
 * The spiral alarm (decided with Houssem 2026-12-05): food usually goes first,
 * then training, journal, people. It looks at the last two full days and
 * fires when two or more early signs show up. Signs that LifeOS can't see yet
 * (no data ever logged) don't count, so a new habit never sets it off.
 */

export type Signal = "food" | "training" | "journal" | "mood" | "steps";

export const SIGNAL_TEXT: Record<Signal, string> = {
  food: "food not logged or over target two days running",
  training: "a planned training missed",
  journal: "no journal for two days",
  mood: "a low mood day",
  steps: "under 3.000 steps yesterday",
};

const weekdayOf = (ymd: string) => WEEKDAYS[(new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7];

export async function spiralSignals(today: string): Promise<Signal[]> {
  if (!hasDatabase()) return [];
  const y = addDays(today, -1);
  const d2 = addDays(today, -2);
  const sb = db();
  const [health, healthEver, journal, journalEver, target, training] = await Promise.all([
    sb.from("health_days").select("day,steps,calories_kcal").in("day", [y, d2]),
    sb.from("health_days").select("day", { count: "exact", head: true }).not("calories_kcal", "is", null).gte("day", addDays(today, -30)),
    sb.from("journal_entries").select("day,mood").in("day", [y, d2]),
    sb.from("journal_entries").select("day", { count: "exact", head: true }),
    getCalorieTarget().catch(() => ({ hasMeasure: false, kcal: null })),
    getTraining().catch(() => null),
  ]);
  const days = new Map((health.data ?? []).map((d) => [d.day, d]));
  const entries = new Map((journal.data ?? []).map((e) => [e.day, e]));
  const out: Signal[] = [];

  // Food: both days unlogged, or above the daily target (only once he's logging at all).
  if ((healthEver.count ?? 0) > 0) {
    const bad = (day: string) => {
      const kcal = days.get(day)?.calories_kcal ?? null;
      return kcal === null || (target.kcal !== null && kcal > target.kcal);
    };
    if (bad(y) && bad(d2)) out.push("food");
  }

  // Training: a planned day in the last two without a workout (Hevy must be connected).
  if (training?.connected && !training.isSample) {
    const plan = weekPlan();
    const trained = new Set(training.workouts.map((w) => w.day));
    const missed = [y, d2].some((d) => plan.find((p) => p.day === weekdayOf(d))?.workout && !trained.has(d));
    if (missed) out.push("training");
  }

  // Journal: nothing written for two days (once he has written at least once).
  if ((journalEver.count ?? 0) > 0 && !entries.has(y) && !entries.has(d2)) out.push("journal");

  // Mood: 1 or 2 on either day.
  if ([y, d2].some((d) => (entries.get(d)?.mood ?? 5) <= 2)) out.push("mood");

  // Steps: yesterday was a full day; only counts if steps came in.
  const steps = days.get(y)?.steps ?? null;
  if (steps !== null && steps < 3000) out.push("steps");

  return out;
}

/** An alarm LifeOS raised today (shown on Today as the reset plan). */
export async function alarmToday(today: string): Promise<Signal[] | null> {
  if (!hasDatabase()) return null;
  const { data } = await db().from("notification_log").select("detail").eq("kind", "alarm").eq("day", today).maybeSingle();
  return data ? ((data.detail as { signals?: Signal[] }).signals ?? []) : null;
}
