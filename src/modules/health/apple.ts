import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db, hasDatabase } from "@/lib/supabase";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";

/**
 * Apple Health arrives through an iPhone Shortcut that posts today's totals to
 * /api/health/ingest with a LifeOS token. Health data is locked while the phone
 * is locked, so the Shortcut runs when MyFitnessPal closes and at 21:30.
 */

export interface HealthDay {
  day: string;
  steps: number | null;
  weight_kg: number | null;
  calories_kcal: number | null;
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** A new token: shown once, only its hash is kept. Older tokens stop working. */
export async function createAppleHealthToken(): Promise<string> {
  const token = `lifeos_ah_${randomBytes(24).toString("base64url")}`;
  const sb = db();
  const { error: e1 } = await sb.from("api_tokens").update({ revoked_at: new Date().toISOString() }).eq("purpose", "apple_health").is("revoked_at", null);
  if (e1) throw new Error(e1.message);
  const { error } = await sb.from("api_tokens").insert({ purpose: "apple_health", token_hash: hashToken(token) });
  if (error) throw new Error(error.message);
  return token;
}

export async function checkAppleHealthToken(token: string): Promise<boolean> {
  if (!hasDatabase() || !/^lifeos_ah_[A-Za-z0-9_-]{32}$/.test(token)) return false;
  const { data } = await db()
    .from("api_tokens")
    .select("id")
    .eq("purpose", "apple_health")
    .eq("token_hash", hashToken(token))
    .is("revoked_at", null)
    .maybeSingle();
  if (!data) return false;
  await db().from("api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return true;
}

/**
 * Shortcuts sends numbers as JSON numbers, but an empty variable can arrive as
 * "", null or 0, and text can carry a Dutch decimal comma. 0 means "nothing yet".
 */
export function healthNumber(v: unknown, min: number, max: number, decimals = 0): number | null {
  // A Shortcuts list of one ("Get Details" on a found sample) arrives as an array.
  if (Array.isArray(v)) return v.length ? healthNumber(v[0], min, max, decimals) : null;
  let n: number;
  if (typeof v === "number") n = v;
  else if (typeof v === "string") {
    // Text like "7.432 stappen", "98,4 kg" or "2150": take the number, Dutch or English notation.
    const m = v.replace(/\s/g, "").match(/-?\d[\d.,]*/);
    if (!m) return null;
    const t = m[0];
    n = Number(
      t.includes(",")
        ? t.replace(/\./g, "").replace(",", ".") // 1.234,5 or 98,4
        : /^-?\d{1,3}(\.\d{3})+$/.test(t)
          ? t.replace(/\./g, "") // 7.432 = thousands
          : t,
    );
  } else return null;
  if (!Number.isFinite(n) || n <= 0) return null;
  const f = 10 ** decimals;
  n = Math.round(n * f) / f;
  return n >= min && n <= max ? n : null;
}

/** Save one day's totals; fields that didn't come in keep what was there. */
export async function saveHealthDay(day: string, values: Omit<HealthDay, "day">): Promise<HealthDay> {
  const patch: Record<string, unknown> = { day, updated_at: new Date().toISOString() };
  for (const [k, v] of Object.entries(values)) if (v !== null) patch[k] = v;
  const { data, error } = await db().from("health_days").upsert(patch).select("day,steps,weight_kg,calories_kcal").single();
  if (error) throw new Error(error.message);
  return { ...data, weight_kg: data.weight_kg === null ? null : Number(data.weight_kg) } as HealthDay;
}

export interface AppleHealthState {
  /** Newest first. */
  days: HealthDay[];
  /** A token exists. */
  connected: boolean;
  lastSync: string | null;
}

export async function getHealthDays(sinceDay: string): Promise<AppleHealthState> {
  if (!hasDatabase()) return sampleHealth(amsterdamYmd(new Date()));
  const sb = db();
  const [{ data, error }, { data: token }] = await Promise.all([
    sb.from("health_days").select("day,steps,weight_kg,calories_kcal").gte("day", sinceDay).order("day", { ascending: false }),
    sb.from("api_tokens").select("last_used_at").eq("purpose", "apple_health").is("revoked_at", null).maybeSingle(),
  ]);
  if (error) throw new Error(`health_days: ${error.message}`);
  return {
    days: (data ?? []).map((d) => ({ ...d, weight_kg: d.weight_kg === null ? null : Number(d.weight_kg) })) as HealthDay[],
    connected: !!token,
    lastSync: token?.last_used_at ?? null,
  };
}

/** Local dev without a database: a believable fortnight. */
function sampleHealth(today: string): AppleHealthState {
  const days = Array.from({ length: 14 }, (_, i) => ({
    day: addDays(today, -i),
    steps: [8400, 6100, 9800, 7200, 4300, 11000, 7600][i % 7],
    weight_kg: Math.round((98.2 + i * 0.12 + (i % 3) * 0.2) * 10) / 10,
    calories_kcal: i === 0 ? 1650 : [2350, 2600, 2280, 3100, 2400, 2250, 2500][i % 7],
  }));
  return { days, connected: true, lastSync: new Date().toISOString() };
}

/** The daily calorie target kept on the "calorie budget" goal measure (null if not set or no such measure). */
export async function getCalorieTarget(): Promise<{ hasMeasure: boolean; kcal: number | null }> {
  if (!hasDatabase()) return { hasMeasure: true, kcal: 2400 };
  const { data } = await db().from("goal_measures").select("amount").eq("source", "calories").is("archived_at", null).limit(1).maybeSingle();
  return { hasMeasure: !!data, kcal: data?.amount ? Number(data.amount) : null };
}
