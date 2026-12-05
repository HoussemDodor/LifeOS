import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { localHours } from "@/lib/format";
import { pushToAll } from "@/lib/push";
import { db } from "@/lib/supabase";
import { hashToken } from "@/modules/health/apple";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { SIGNAL_TEXT, spiralSignals } from "@/modules/goals/spiral";

/**
 * Called by Supabase pg_cron (see migration 0016) twice per slot, an hour
 * apart, so one of the two lands on the right Amsterdam time in summer and in
 * winter. Outside the login gate (middleware); checks its own cron token.
 *   ?slot=morning  10:00  spiral alarm
 *   ?slot=evening  21:30  journal reminder
 * Each kind goes out at most once a day (notification_log).
 */
export const maxDuration = 60;

const SLOTS = { morning: 10, evening: 21.5 } as const;

async function authorized(req: NextRequest): Promise<boolean> {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!/^lifeos_cron_[A-Za-z0-9_-]{32,}$/.test(token)) return false;
  const { data } = await db().from("api_tokens").select("id").eq("purpose", "cron").eq("token_hash", hashToken(token)).is("revoked_at", null).maybeSingle();
  return !!data;
}

/** Claim today's slot for a kind; false when it already went out. */
async function claim(kind: "journal" | "alarm", day: string, detail: object): Promise<boolean> {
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
  if (slot !== "morning" && slot !== "evening") return NextResponse.json({ error: "Unknown slot" }, { status: 400 });

  const now = new Date();
  const today = amsterdamYmd(now);
  // Only the call that lands near the right local time acts (the other is the DST twin).
  if (Math.abs(localHours(now) - SLOTS[slot]) > 0.34) return NextResponse.json({ ok: true, skipped: "not this hour" });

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

  // Morning: the spiral alarm. Two or more signs, and not already raised yesterday.
  const signals = await spiralSignals(today);
  if (signals.length < 2) return NextResponse.json({ ok: true, signals });
  const { data: recent } = await db().from("notification_log").select("day").eq("kind", "alarm").gte("day", addDays(today, -1));
  if (recent?.length) return NextResponse.json({ ok: true, signals, skipped: "raised yesterday" });
  if (!(await claim("alarm", today, { signals }))) return NextResponse.json({ ok: true, skipped: "already sent" });
  const r = await pushToAll({
    title: "Small reset today",
    body: `Noticed ${signals.map((s) => SIGNAL_TEXT[s]).slice(0, 2).join(" and ")}. Start with a shower and a ten-minute walk.`,
    url: "/",
    tag: "alarm",
  });
  revalidatePath("/");
  return NextResponse.json({ ok: true, signals, alarm: r });
}
