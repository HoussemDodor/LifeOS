"use server";

import { revalidatePath } from "next/cache";
import { isSignedIn } from "@/lib/require-session";
import { db, hasDatabase } from "@/lib/supabase";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { measureCycleFor, mondayOf, monthStart } from "./cycles";
import { JOURNAL_DAYS, type GoalActionResult } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const fail = (error: string): GoalActionResult => ({ ok: false, error });

async function guard(): Promise<GoalActionResult | null> {
  if (!(await isSignedIn())) return fail("Sign in again.");
  if (!hasDatabase()) return { ok: true }; // sample data: nothing to write
  return null;
}

function refresh() {
  revalidatePath("/goals");
  revalidatePath("/goals/journal");
  revalidatePath("/");
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");

/** Approve a draft goal: from now on it counts in the weekly score. */
export async function approveGoal(goalId: string): Promise<GoalActionResult> {
  const stop = await guard();
  if (stop) return stop;
  if (typeof goalId !== "string" || !UUID.test(goalId)) return fail("That goal can’t be changed.");
  const { error } = await db()
    .from("goals")
    .update({ status: "active", approved_at: new Date().toISOString() })
    .eq("id", goalId)
    .eq("status", "draft");
  if (error) return fail("Couldn’t approve. Try again.");
  refresh();
  return { ok: true };
}

/** Tick or untick a measure for this week or month (or last week/month, to catch up). */
export async function setMeasureCheck(measureId: string, period: string, done: boolean): Promise<GoalActionResult> {
  const stop = await guard();
  if (stop) return stop;
  const today = amsterdamYmd(new Date());
  const allowed = [mondayOf(today), mondayOf(addDays(today, -7)), monthStart(today), monthStart(addDays(monthStart(today), -1))];
  if (typeof measureId !== "string" || !UUID.test(measureId) || typeof period !== "string" || !allowed.includes(period) || typeof done !== "boolean") {
    return fail("That week can’t be changed anymore.");
  }
  const { error } = done
    ? await db().from("goal_checks").upsert({ measure_id: measureId, period }, { ignoreDuplicates: true })
    : await db().from("goal_checks").delete().eq("measure_id", measureId).eq("period", period);
  if (error) return fail("Couldn’t save. Try again.");
  refresh();
  return { ok: true };
}

export interface GoalEdit {
  id: string;
  title: string;
  why: string;
  evidence: string;
  cycleTarget: string;
  /** Lead measures shown in the editor: existing (id) or new (id null, ticked by hand each week). */
  measures: { id: string | null; name: string }[];
}

/** Save the goal editor: texts, this cycle's target, and the lead measures (removed ones are archived, never deleted). */
export async function updateGoal(edit: GoalEdit): Promise<GoalActionResult> {
  const stop = await guard();
  if (stop) return stop;
  if (!edit || typeof edit.id !== "string" || !UUID.test(edit.id)) return fail("That goal can’t be changed.");
  const title = text(edit.title, 120);
  if (!title) return fail("Give the goal a title.");
  if (!Array.isArray(edit.measures) || edit.measures.length > 6) return fail("Keep it to 6 lead measures or fewer.");
  const measures = edit.measures.map((m) => ({ id: m?.id ?? null, name: text(m?.name, 120) }));
  if (measures.some((m) => !m.name)) return fail("Every lead measure needs a name.");
  if (measures.some((m) => m.id !== null && (typeof m.id !== "string" || !UUID.test(m.id)))) return fail("That measure can’t be changed.");

  const sb = db();
  const cycle = measureCycleFor(mondayOf(amsterdamYmd(new Date())));
  const { error } = await sb
    .from("goals")
    .update({ title, why: text(edit.why, 1000), evidence: text(edit.evidence, 500) })
    .eq("id", edit.id);
  if (error) return fail("Couldn’t save the goal. Try again.");

  const target = text(edit.cycleTarget, 200);
  const t = target
    ? await sb.from("goal_cycle_targets").upsert({ goal_id: edit.id, cycle, target })
    : await sb.from("goal_cycle_targets").delete().eq("goal_id", edit.id).eq("cycle", cycle);
  if (t.error) return fail("Couldn’t save the cycle target. Try again.");

  const { data: current, error: e2 } = await sb
    .from("goal_measures")
    .select("id,from_cycle,to_cycle")
    .eq("goal_id", edit.id)
    .is("archived_at", null);
  if (e2) return fail("Couldn’t save the measures. Try again.");
  // Only measures of this cycle are in the editor; later cycles' measures stay as they are.
  const shown = new Set((current ?? []).filter((m) => m.from_cycle <= cycle && (m.to_cycle === null || m.to_cycle >= cycle)).map((m) => m.id));
  const keep = new Set(measures.map((m) => m.id).filter(Boolean) as string[]);
  if ([...keep].some((id) => !shown.has(id))) return fail("That measure can’t be changed.");

  const now = new Date().toISOString();
  const removed = [...shown].filter((id) => !keep.has(id));
  if (removed.length) {
    const r = await sb.from("goal_measures").update({ archived_at: now }).in("id", removed);
    if (r.error) return fail("Couldn’t save the measures. Try again.");
  }
  for (const [i, m] of measures.entries()) {
    const r = m.id
      ? await sb.from("goal_measures").update({ name: m.name, sort: i }).eq("id", m.id)
      : await sb.from("goal_measures").insert({ goal_id: edit.id, name: m.name, cadence: "week", source: "manual", from_cycle: cycle, sort: i });
    if (r.error) return fail("Couldn’t save the measures. Try again.");
  }
  refresh();
  return { ok: true };
}

export interface JournalInput {
  day: string;
  mood: number | null;
  energy: number | null;
  win: string;
  obstacle: string;
  note: string;
}

const score = (v: unknown) => (v === null ? null : typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5 ? v : undefined);

/** Save an evening entry for today or up to two days back. */
export async function saveJournal(input: JournalInput): Promise<GoalActionResult> {
  const stop = await guard();
  if (stop) return stop;
  const today = amsterdamYmd(new Date());
  if (!input || typeof input.day !== "string" || !YMD.test(input.day) || input.day > today || input.day < addDays(today, -(JOURNAL_DAYS - 1))) {
    return fail("That day can’t be written anymore.");
  }
  const mood = score(input.mood);
  const energy = score(input.energy);
  if (mood === undefined || energy === undefined) return fail("Mood and energy go from 1 to 5.");
  const { error } = await db()
    .from("journal_entries")
    .upsert({
      day: input.day,
      mood,
      energy,
      win: text(input.win, 500),
      obstacle: text(input.obstacle, 500),
      note: text(input.note, 2000),
      updated_at: new Date().toISOString(),
    });
  if (error) {
    console.error("saveJournal:", error.message);
    return fail("Couldn’t save. Try again.");
  }
  refresh();
  return { ok: true };
}
