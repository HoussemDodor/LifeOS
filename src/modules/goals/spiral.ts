import "server-only";
import { db, hasDatabase } from "@/lib/supabase";
import { addDays } from "@/modules/habits/streak";

/**
 * The spiral alarm. Decided with Houssem 2026-12-06 (the earlier 2-of-5-signs
 * rule was too loose): it fires only when he walked under 2.500 steps on both
 * of the last two full days. A day with no steps data from Apple Health never
 * counts, so a missed sync can't set it off.
 */

/** Older alarms (before 2026-12-06) stored other signs too; they still render. */
export type Signal = "food" | "training" | "journal" | "mood" | "steps";

export const STEPS_FLOOR = 2500;

export const SIGNAL_TEXT: Record<Signal, string> = {
  food: "food not logged or over target two days running",
  training: "a planned training missed",
  journal: "no journal for two days",
  mood: "a low mood day",
  steps: "under 2.500 steps two days running",
};

export async function spiralSignals(today: string): Promise<Signal[]> {
  if (!hasDatabase()) return [];
  const days = [addDays(today, -1), addDays(today, -2)];
  const { data, error } = await db().from("health_days").select("day,steps").in("day", days);
  if (error) throw new Error(`health_days: ${error.message}`);
  const steps = new Map((data ?? []).map((d) => [d.day, d.steps as number | null]));
  const low = days.every((d) => {
    const n = steps.get(d);
    return n !== undefined && n !== null && n < STEPS_FLOOR;
  });
  return low ? ["steps"] : [];
}

/** An alarm LifeOS raised today (shown on Today as the reset plan). */
export async function alarmToday(today: string): Promise<Signal[] | null> {
  if (!hasDatabase()) return null;
  const { data } = await db().from("notification_log").select("detail").eq("kind", "alarm").eq("day", today).maybeSingle();
  return data ? ((data.detail as { signals?: Signal[] }).signals ?? []) : null;
}
