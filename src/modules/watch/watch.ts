import "server-only";
import { getAiUsageMonth } from "@/lib/ai-usage";
import { localHours } from "@/lib/format";
import { hasNotion } from "@/lib/notion";
import { pushToAll } from "@/lib/push";
import { db, hasDatabase } from "@/lib/supabase";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { hasBriefing } from "@/modules/today/data";

/**
 * Failure alerts (requirement P17). pg_cron calls /api/cron/notify?slot=watch
 * every hour; this finds what's wrong, keeps each problem in `watch_alerts`
 * until it's gone, and pushes each one once when it first shows up.
 * Today shows the open ones.
 */
export interface WatchAlert {
  key: string;
  title: string;
  body: string;
  href: string | null;
}

const ROUTINES_URL = "https://claude.ai/code/routines";
const BRIEF_DUE = 17; // the routine writes at 16:30 Amsterdam; give it half an hour

const shortDate = (ymd: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));

async function findProblems(now: Date): Promise<WatchAlert[]> {
  const today = amsterdamYmd(now);
  const found: WatchAlert[] = [];
  const check = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      console.error(`watch: ${name} check failed`, err);
    }
  };

  // 1. The 16:30 brief.
  await check("brief", async () => {
    if (!hasNotion() || localHours(now) < BRIEF_DUE) return;
    if (await hasBriefing(today)) return;
    found.push({
      key: `brief:${today}`,
      title: "Today’s brief didn’t arrive",
      body: "The 16:30 routine hasn’t written today’s brief to Notion. Check its last run in Claude routines.",
      href: ROUTINES_URL,
    });
  });

  // 2. Scheduled calls (journal reminder, spiral alarm, Sunday review, this check) in the last 6 hours.
  await check("reminders", async () => {
    const since = new Date(now.getTime() - 6 * 3600_000).toISOString();
    const { data, error } = await db().rpc("lifeos_cron_problems", { since });
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { what: string; at: string }[];
    if (!rows.length) return;
    const last = rows.map((r) => r.what).slice(0, 2).join("; ");
    found.push({
      key: "reminders",
      title: "A scheduled reminder didn’t go through",
      body: `The journal reminder, spiral alarm or Sunday review couldn’t reach LifeOS. Last: ${last}.`,
      href: null,
    });
  });

  // 3. Apple Health data: nothing for two full days means the Shortcut automation stopped.
  await check("health", async () => {
    const { data, error } = await db().from("health_days").select("day").order("day", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return; // never set up: nothing to warn about
    if (data.day >= addDays(today, -2)) return;
    found.push({
      key: "health",
      title: "No Apple Health data coming in",
      body: `The last data is from ${shortDate(data.day)}. The Shortcut automation on your iPhone may have stopped.`,
      href: "/health",
    });
  });

  // 4. The monthly AI budget: once it's used up, the coaches and the Sunday review skip.
  await check("budget", async () => {
    const usage = await getAiUsageMonth(now);
    if (!usage?.capUsd || usage.costUsd < usage.capUsd) return;
    const usd = (n: number) => `US$ ${n.toFixed(2)}`;
    found.push({
      key: `budget:${today.slice(0, 7)}`,
      title: "AI budget used up",
      body: `${usd(usage.costUsd)} of ${usd(usage.capUsd)} spent this month. The coaches and the Sunday review skip until the 1st.`,
      href: null,
    });
  });

  return found;
}

/** The hourly run: store what's wrong, close what's fixed, push what's new. */
export async function runWatch(now = new Date()) {
  const problems = await findProblems(now);
  const sb = db();
  const stamp = now.toISOString();
  const { data: open, error } = await sb.from("watch_alerts").select("key,pushed_at").is("resolved_at", null);
  if (error) throw new Error(error.message);
  const openKeys = new Map((open ?? []).map((a) => [a.key as string, a.pushed_at as string | null]));

  // Close what's no longer found.
  const fixed = [...openKeys.keys()].filter((k) => !problems.some((p) => p.key === k));
  if (fixed.length) await sb.from("watch_alerts").update({ resolved_at: stamp }).in("key", fixed);

  const pushed: string[] = [];
  for (const p of problems) {
    const isNew = !openKeys.has(p.key);
    const row = { key: p.key, title: p.title, body: p.body, href: p.href, last_seen_at: stamp, resolved_at: null, ...(isNew ? { opened_at: stamp, pushed_at: null } : {}) };
    const { error: e } = await sb.from("watch_alerts").upsert(row, { onConflict: "key" });
    if (e) throw new Error(e.message);
    if (!isNew && openKeys.get(p.key)) continue; // already pushed while open
    const r = await pushToAll({ title: p.title, body: p.body, url: "/", tag: `watch-${p.key}` });
    if (r.sent > 0) {
      await sb.from("watch_alerts").update({ pushed_at: stamp }).eq("key", p.key);
      pushed.push(p.key);
    }
  }
  return { problems: problems.map((p) => p.key), fixed, pushed };
}

/** Open alerts for the card on Today. */
export async function openAlerts(): Promise<WatchAlert[]> {
  if (!hasDatabase()) return [];
  const { data, error } = await db().from("watch_alerts").select("key,title,body,href").is("resolved_at", null).order("opened_at");
  if (error) throw new Error(error.message);
  return data ?? [];
}
