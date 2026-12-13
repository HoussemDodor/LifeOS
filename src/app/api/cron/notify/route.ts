import { revalidatePath } from "next/cache";
import { after, NextResponse, type NextRequest } from "next/server";
import { localHours } from "@/lib/format";
import { pushToAll } from "@/lib/push";
import { db } from "@/lib/supabase";
import { hashToken } from "@/modules/health/apple";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { createReview, reviewWeekFor, runReview } from "@/modules/goals/review";
import { SIGNAL_TEXT, spiralSignals } from "@/modules/goals/spiral";
import { getAiUsageMonth } from "@/lib/ai-usage";
import { runWatch } from "@/modules/watch/watch";

/**
 * Called by Supabase pg_cron (see migration 0016) twice per slot, an hour
 * apart, so one of the two lands on the right Amsterdam time in summer and in
 * winter. Outside the login gate (middleware); checks its own cron token.
 *   ?slot=morning  10:00  spiral alarm
 *   ?slot=evening  21:30  journal reminder
 *   ?slot=review   Sunday 19:00  the goal coach's weekly review (notifies when ready)
 *   ?slot=watch    every hour    failure alerts (src/modules/watch/watch.ts, migration 0020)
 * Each kind goes out at most once a day (notification_log).
 */
// The review runs after the response (after()), and takes one to three minutes.
export const maxDuration = 300;

const SLOTS = { morning: 10, evening: 21.5, review: 19 } as const;

async function authorized(req: NextRequest): Promise<boolean> {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!/^lifeos_cron_[A-Za-z0-9_-]{32,}$/.test(token)) return false;
  const { data } = await db().from("api_tokens").select("id").eq("purpose", "cron").eq("token_hash", hashToken(token)).is("revoked_at", null).maybeSingle();
  return !!data;
}

/** Claim today's slot for a kind; false when it already went out. */
async function claim(kind: "journal" | "alarm" | "review", day: string, detail: object): Promise<boolean> {
  const { data, error } = await db()
    .from("notification_log")
    .upsert({ kind, day, detail }, { onConflict: "kind,day", ignoreDuplicates: true })
    .select("kind");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function POST(req: NextRequest) {
  if (!(await authorized(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const slot = req.nextUrl.searchParams.get("slot");
  if (slot === "watch") {
    const r = await runWatch();
    if (r.problems.length || r.fixed.length) revalidatePath("/");
    return NextResponse.json({ ok: true, ...r });
  }
  if (slot !== "morning" && slot !== "evening" && slot !== "review") return NextResponse.json({ error: "Unknown slot" }, { status: 400 });

  const now = new Date();
  const today = amsterdamYmd(now);
  // Only the call that lands near the right local time acts (the other is the DST twin).
  if (Math.abs(localHours(now) - SLOTS[slot]) > 0.34) return NextResponse.json({ ok: true, skipped: "not this hour" });

  if (slot === "review") {
    if (new Date(`${today}T00:00:00Z`).getUTCDay() !== 0) return NextResponse.json({ ok: true, skipped: "not Sunday" });
    if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ ok: true, skipped: "no Anthropic key" });
    const usage = await getAiUsageMonth();
    if (usage?.capUsd && usage.costUsd >= usage.capUsd) return NextResponse.json({ ok: true, skipped: "AI budget used up" });
    if (!(await claim("review", today, {}))) return NextResponse.json({ ok: true, skipped: "already ran" });
    const r = await createReview(reviewWeekFor(today), "schedule");
    if ("error" in r) return NextResponse.json({ ok: true, skipped: r.error });
    after(() => runReview(r.id, r.facts, true));
    return NextResponse.json({ ok: true, review: r.id });
  }

  if (slot === "evening") {
    const { data: entry } = await db().from("journal_entries").select("day").eq("day", today).maybeSingle();
    if (entry) return NextResponse.json({ ok: true, skipped: "journal already written" });
    if (!(await claim("journal", today, {}))) return NextResponse.json({ ok: true, skipped: "already sent" });
    const r = await pushToAll({
      title: "Two minutes for today",
      body: "Mood, energy, one win. That’s enough.",
      url: "/goals/journal",
      tag: "journal",
    });
    return NextResponse.json({ ok: true, journal: r });
  }

  // Morning: the spiral alarm (under 2.500 steps two days running), not already raised yesterday.
  const signals = await spiralSignals(today);
  if (!signals.length) return NextResponse.json({ ok: true, signals });
  const { data: recent } = await db().from("notification_log").select("day").eq("kind", "alarm").gte("day", addDays(today, -1));
  if (recent?.length) return NextResponse.json({ ok: true, signals, skipped: "raised yesterday" });
  if (!(await claim("alarm", today, { signals }))) return NextResponse.json({ ok: true, skipped: "already sent" });
  const r = await pushToAll({
    title: "Small reset today",
    body: `Noticed ${signals.map((s) => SIGNAL_TEXT[s]).join(" and ")}. Start with a shower and a ten-minute walk.`,
    url: "/",
    tag: "alarm",
  });
  revalidatePath("/");
  return NextResponse.json({ ok: true, signals, alarm: r });
}
