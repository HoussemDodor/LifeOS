import "server-only";
import { db, hasDatabase } from "@/lib/supabase";
import { getDataSource, hasNotion, queryDataSource, updatePageProperties } from "@/lib/notion";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";

/**
 * Hevy (requirement H2). Copies workouts from the Hevy public API into
 * Supabase and ticks that day's "Train …" task in Notion once a workout is
 * logged. API: https://developers.hevy.com (personal key in the `api-key`
 * header, needs Hevy Pro; pages hold at most 10 workouts).
 */
const API = "https://api.hevyapp.com/v1";
/** Opening a screen syncs at most this often; the webhook and "Sync now" skip the wait. */
const MIN_INTERVAL_MS = 5 * 60 * 1000;
/** Only workouts from the last few days tick Notion tasks (never the whole history on the first sync). */
const TICK_WINDOW_DAYS = 2;

export const hasHevy = () => Boolean(process.env.HEVY_API_KEY) && hasDatabase();

/* ---------- Hevy API ---------- */

interface HevySet {
  type: string;
  weight_kg: number | null;
  reps: number | null;
}
interface HevyWorkout {
  id: string;
  title: string;
  start_time: string;
  end_time: string | null;
  updated_at: string;
  exercises: { title: string; sets: HevySet[] }[];
}
type HevyEvent = { type: "updated"; workout: HevyWorkout } | { type: "deleted"; id: string };

async function hevy<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { "api-key": process.env.HEVY_API_KEY!, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401) throw new Error("Hevy refused the API key (401). Check HEVY_API_KEY and that Hevy Pro is active.");
  if (res.status === 429) throw new Error("Hevy rate limit reached (429). It resets within 5 minutes.");
  if (!res.ok) throw new Error(`Hevy ${path} returned ${res.status}`);
  return res.json() as Promise<T>;
}

/** Walks every page of a Hevy list (newest first). */
async function allPages<T>(path: string, key: string): Promise<T[]> {
  const out: T[] = [];
  const sep = path.includes("?") ? "&" : "?";
  for (let page = 1; page <= 500; page++) {
    let body: Record<string, unknown> & { page_count?: number };
    try {
      body = await hevy(`${path}${sep}page=${page}&pageSize=10`);
    } catch (err) {
      // Hevy answers 404 for a page past the end (e.g. no events at all).
      if (page > 1 || !/returned 404/.test(String(err))) throw err;
      return out;
    }
    out.push(...((body[key] as T[]) ?? []));
    if (!body.page_count || page >= body.page_count) break;
  }
  return out;
}

/* ---------- mapping ---------- */

export interface ExerciseSummary {
  title: string;
  sets: number;
  /** Heaviest working set. */
  best: { weight_kg: number; reps: number } | null;
}

function toRow(w: HevyWorkout) {
  let volume = 0;
  let setCount = 0;
  const exercises: ExerciseSummary[] = w.exercises.map((e) => {
    const working = e.sets.filter((s) => s.type !== "warmup");
    let best: ExerciseSummary["best"] = null;
    for (const s of working) {
      volume += (s.weight_kg ?? 0) * (s.reps ?? 0);
      if (s.weight_kg != null && s.reps && (!best || s.weight_kg > best.weight_kg)) best = { weight_kg: s.weight_kg, reps: s.reps };
    }
    setCount += working.length;
    return { title: e.title, sets: working.length, best };
  });
  return {
    id: w.id,
    title: w.title || "Workout",
    day: amsterdamYmd(new Date(w.start_time)),
    start_time: w.start_time,
    end_time: w.end_time,
    volume_kg: Math.round(volume * 10) / 10,
    set_count: setCount,
    exercises,
    updated_at: w.updated_at,
    synced_at: new Date().toISOString(),
  };
}

/* ---------- sync ---------- */

export interface SyncResult {
  ran: boolean;
  /** Workouts added, changed or removed. */
  changed: number;
  ticked: number;
  error?: string;
}

/**
 * Brings Supabase up to date with Hevy. The first run copies the whole history;
 * later runs only ask for what changed since the last run (`/workouts/events`).
 * Without `force` it does nothing if the last sync was under 5 minutes ago.
 */
export async function syncHevy({ force = false } = {}): Promise<SyncResult> {
  if (!hasHevy()) return { ran: false, changed: 0, ticked: 0 };
  const sb = db();
  const { data: state } = await sb.from("hevy_sync").select("cursor_at, synced_at").eq("id", 1).maybeSingle();
  if (!force && state?.synced_at && Date.now() - Date.parse(state.synced_at) < MIN_INTERVAL_MS) {
    return { ran: false, changed: 0, ticked: 0 };
  }

  const startedAt = new Date().toISOString();
  // Claim the slot first so two screens opening at once don't both sync.
  await sb.from("hevy_sync").upsert({ id: 1, cursor_at: state?.cursor_at ?? null, synced_at: startedAt });

  try {
    let changed = 0;
    if (!state?.cursor_at) {
      const workouts = await allPages<HevyWorkout>("/workouts", "workouts");
      changed = await upsert(workouts);
    } else {
      // A minute of overlap: events are idempotent, missing one is not.
      const since = new Date(Date.parse(state.cursor_at) - 60_000).toISOString();
      const events = await allPages<HevyEvent>(`/workouts/events?since=${encodeURIComponent(since)}`, "events");
      const updated = events.filter((e): e is Extract<HevyEvent, { type: "updated" }> => e.type === "updated").map((e) => e.workout);
      const deleted = events.filter((e): e is Extract<HevyEvent, { type: "deleted" }> => e.type === "deleted").map((e) => e.id);
      changed = await upsert(updated);
      if (deleted.length) {
        const { error } = await sb.from("hevy_workouts").delete().in("id", deleted);
        if (error) throw error;
        changed += deleted.length;
      }
    }
    const ticked = await tickTrainTasks();
    await sb.from("hevy_sync").upsert({ id: 1, cursor_at: startedAt, synced_at: startedAt, last_error: null });
    return { ran: true, changed, ticked };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Hevy sync failed:", msg);
    // Keep the old cursor so the next run retries the same window.
    await sb.from("hevy_sync").upsert({ id: 1, cursor_at: state?.cursor_at ?? null, synced_at: startedAt, last_error: msg.slice(0, 500) });
    return { ran: true, changed: 0, ticked: 0, error: msg };
  }
}

async function upsert(workouts: HevyWorkout[]): Promise<number> {
  if (!workouts.length) return 0;
  // Keep notion_ticked as it is: it is left out of the row, so an update doesn't reset it.
  const { error } = await db().from("hevy_workouts").upsert(workouts.map(toRow), { onConflict: "id" });
  if (error) throw error;
  return workouts.length;
}

/**
 * Houssem's choice (2026-12-05): a logged workout ticks that day's open
 * "Train …" task in Notion. Each workout tries once (`notion_ticked`), so a
 * task he unticks himself stays unticked.
 */
async function tickTrainTasks(): Promise<number> {
  const sb = db();
  const from = addDays(amsterdamYmd(new Date()), -TICK_WINDOW_DAYS);
  const { data } = await sb.from("hevy_workouts").select("id, day").eq("notion_ticked", false).gte("day", from);
  if (!data?.length) return 0;
  if (!hasNotion()) return 0;

  const ds = process.env.NOTION_TASKS_DS!;
  const { properties } = await getDataSource(ds);
  const done = Object.values(properties).find((p) => p.type === "checkbox");
  if (!done) return 0;

  let ticked = 0;
  for (const day of new Set(data.map((w) => w.day as string))) {
    const { results } = await queryDataSource(
      ds,
      {
        filter: {
          and: [
            { property: "Task", title: { starts_with: "Train" } },
            { property: "Due Date", date: { equals: day } },
            { property: done.id, checkbox: { equals: false } },
          ],
        },
        page_size: 5,
      },
      { fresh: true },
    );
    for (const page of results) {
      await updatePageProperties(page.id, { [done.id]: { checkbox: true } });
      ticked++;
    }
  }
  await sb.from("hevy_workouts").update({ notion_ticked: true }).in("id", data.map((w) => w.id));
  return ticked;
}

/* ---------- reading ---------- */

export interface WorkoutRow {
  id: string;
  title: string;
  day: string;
  start_time: string;
  end_time: string | null;
  volume_kg: number;
  set_count: number;
  exercises: ExerciseSummary[];
}

export interface HevyState {
  connected: boolean;
  /** Newest first. */
  workouts: WorkoutRow[];
  syncedAt: string | null;
  lastError: string | null;
}

/** Workouts from `sinceDay` on (Amsterdam YYYY-MM-DD), newest first. */
export async function getWorkouts(sinceDay: string): Promise<HevyState> {
  if (!hasHevy()) return { connected: false, workouts: [], syncedAt: null, lastError: null };
  const sb = db();
  const [{ data: rows, error }, { data: state }] = await Promise.all([
    sb
      .from("hevy_workouts")
      .select("id, title, day, start_time, end_time, volume_kg, set_count, exercises")
      .gte("day", sinceDay)
      .order("start_time", { ascending: false }),
    sb.from("hevy_sync").select("synced_at, last_error").eq("id", 1).maybeSingle(),
  ]);
  if (error) throw error;
  return {
    connected: true,
    workouts: (rows ?? []).map((r) => ({ ...r, volume_kg: Number(r.volume_kg) }) as WorkoutRow),
    syncedAt: state?.synced_at ?? null,
    lastError: state?.last_error ?? null,
  };
}
