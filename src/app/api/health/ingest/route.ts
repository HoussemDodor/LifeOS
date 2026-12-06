import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { checkAppleHealthToken, healthNumber, saveHealthDay } from "@/modules/health/apple";

/**
 * The Apple Health Shortcut posts today's totals here:
 *   Authorization: Bearer lifeos_ah_…
 *   { "steps": 7432, "calories": 2150, "weight": 98.4, "weight_date": "2026-12-04", "date": "2026-12-06" (optional) }
 * weight is the latest weigh-in, whatever day it was; weight_date (yyyy-MM-dd, or any text
 * starting with it) saves it on that day. Without one it counts for today.
 * Outside the login gate (see middleware), so it checks its own token.
 */
export async function POST(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!(await checkAppleHealthToken(token))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Send JSON." }, { status: 400 });

  const today = amsterdamYmd(new Date());
  // A date is optional; it may only be today or the two days before.
  const day =
    typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) && body.date <= today && body.date >= addDays(today, -2)
      ? body.date
      : today;

  // The latest weigh-in may be from an earlier day (up to 30 days back): save it there.
  const wd = typeof body.weight_date === "string" ? body.weight_date.trim().slice(0, 10) : "";
  const weightDay = /^\d{4}-\d{2}-\d{2}$/.test(wd) && wd <= today && wd >= addDays(today, -30) ? wd : day;

  const values = {
    steps: healthNumber(body.steps, 1, 200_000),
    weight_kg: healthNumber(body.weight, 30, 300, 1),
    calories_kcal: healthNumber(body.calories, 1, 20_000),
  };
  // Always echo what came in, so the Shortcut's result shows why a value is missing.
  const raw = (v: unknown) =>
    v === undefined ? "missing" : v === null ? "null" : typeof v === "string" || typeof v === "number" ? v : Array.isArray(v) ? `list of ${v.length}` : typeof v;
  const received = { steps: raw(body.steps), calories: raw(body.calories), weight: raw(body.weight), weight_date: raw(body.weight_date) };
  if (values.steps === null && values.weight_kg === null && values.calories_kcal === null) {
    return NextResponse.json({
      ok: true,
      day,
      saved: null,
      note: "Nothing to save yet: no steps, weight or calories above 0 for this day.",
      received,
    });
  }
  try {
    const { weight_kg, ...rest } = values;
    const elsewhere = weight_kg !== null && weightDay !== day;
    const weight = elsewhere ? await saveHealthDay(weightDay, { steps: null, calories_kcal: null, weight_kg }) : null;
    const forDay = elsewhere ? { ...rest, weight_kg: null } : values;
    const saved = forDay.steps !== null || forDay.calories_kcal !== null || forDay.weight_kg !== null ? await saveHealthDay(day, forDay) : null;
    revalidatePath("/");
    revalidatePath("/health");
    revalidatePath("/goals");
    return NextResponse.json({ ok: true, day, saved, ...(weight && { weight: { day: weightDay, kg: weight.weight_kg } }), received });
  } catch (err) {
    console.error("health ingest:", err);
    return NextResponse.json({ error: "Couldn’t save." }, { status: 500 });
  }
}
