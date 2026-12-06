import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { checkAppleHealthToken, healthNumber, saveHealthDay } from "@/modules/health/apple";

/**
 * The Apple Health Shortcut posts today's totals here:
 *   Authorization: Bearer lifeos_ah_…
 *   { "steps": 7432, "calories": 2150, "weight": 98.4, "date": "2026-12-06" (optional) }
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

  const values = {
    steps: healthNumber(body.steps, 1, 200_000),
    weight_kg: weightKg(body.weight),
    calories_kcal: healthNumber(body.calories, 1, 20_000),
  };
  // Always echo what came in, so the Shortcut's result shows why a value is missing.
  const raw = (v: unknown) =>
    v === undefined ? "missing" : v === null ? "null" : typeof v === "string" || typeof v === "number" ? v : Array.isArray(v) ? `list of ${v.length}` : typeof v;
  const received = { steps: raw(body.steps), calories: raw(body.calories), weight: raw(body.weight) };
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
    const saved = await saveHealthDay(day, values);
    revalidatePath("/");
    revalidatePath("/health");
    revalidatePath("/goals");
    return NextResponse.json({ ok: true, day, saved, received });
  } catch (err) {
    console.error("health ingest:", err);
    return NextResponse.json({ error: "Couldn’t save." }, { status: 500 });
  }
}

/**
 * Body weight in kg. The Shortcut can drop the decimal separator (102,5 arrives as
 * 1025): a whole number from 300 to 3000 can't be a body weight, so it's read as tenths.
 */
function weightKg(v: unknown): number | null {
  const n = healthNumber(v, 30, 3000, 1);
  if (n === null || n <= 300) return n;
  return Number.isInteger(n) ? Math.round(n) / 10 : null;
}
