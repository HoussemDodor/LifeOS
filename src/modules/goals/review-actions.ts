"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { isSignedIn } from "@/lib/require-session";
import { db, hasDatabase } from "@/lib/supabase";
import { getAiUsageMonth } from "@/lib/ai-usage";
import { hasAnthropic } from "@/modules/finance/coach";
import { amsterdamYmd } from "@/modules/habits/streak";
import { createReview, reviewWeekFor, runReview } from "./review";
import type { GoalActionResult } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => {
  revalidatePath("/goals");
  revalidatePath("/goals/review");
};

/** Run the review now (the Sunday 19:00 run does the same on its own). */
export async function startReview(): Promise<GoalActionResult> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase()) return { ok: false, error: "Sample mode: connect Supabase to run a review." };
  if (!hasAnthropic()) return { ok: false, error: "Add the Anthropic API key first (see Finance → Spending)." };
  const usage = await getAiUsageMonth();
  if (usage?.capUsd && usage.costUsd >= usage.capUsd) return { ok: false, error: `This month’s AI budget (US$ ${usage.capUsd}) is used up.` };

  const r = await createReview(reviewWeekFor(amsterdamYmd(new Date())), "manual");
  if ("error" in r) return { ok: false, error: r.error };
  after(() => runReview(r.id, r.facts, false));
  refresh();
  return { ok: true };
}

/**
 * Accept next week's priorities: each proposal is kept (maybe reworded) or
 * dropped. Only proposals still open can be decided.
 */
export async function decidePriorities(items: { id: string; text: string; keep: boolean }[]): Promise<GoalActionResult> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase()) return { ok: true };
  if (!Array.isArray(items) || items.length === 0 || items.length > 3) return { ok: false, error: "That isn’t possible." };
  for (const i of items) {
    if (typeof i?.id !== "string" || !UUID.test(i.id) || typeof i.text !== "string" || typeof i.keep !== "boolean") {
      return { ok: false, error: "That isn’t possible." };
    }
    if (i.keep && (i.text.trim().length === 0 || i.text.trim().length > 200)) {
      return { ok: false, error: "Each priority needs a short line (up to 200 characters)." };
    }
  }
  if (!items.some((i) => i.keep)) return { ok: false, error: "Keep at least one priority." };
  const now = new Date().toISOString();
  for (const i of items) {
    const { error } = await db()
      .from("goal_priorities")
      .update(i.keep ? { status: "accepted", text: i.text.trim(), decided_at: now } : { status: "dropped", decided_at: now })
      .eq("id", i.id)
      .eq("status", "proposed");
    if (error) return { ok: false, error: "Couldn’t save. Try again." };
  }
  refresh();
  return { ok: true };
}

/** Tick an accepted priority done (or undo). */
export async function setPriorityDone(id: string, done: boolean): Promise<GoalActionResult> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase()) return { ok: true };
  if (typeof id !== "string" || !UUID.test(id) || typeof done !== "boolean") return { ok: false, error: "That isn’t possible." };
  const { error } = await db().from("goal_priorities").update({ done }).eq("id", id).eq("status", "accepted");
  if (error) return { ok: false, error: "Couldn’t save. Try again." };
  refresh();
  return { ok: true };
}
