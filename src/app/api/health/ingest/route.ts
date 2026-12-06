import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { checkAppleHealthToken, healthNumber, saveHealthDay } from "@/modules/health/apple";

/**
 * The Apple Health Shortcut posts today's totals here:
 *   Authorization: Bearer lifeos_ah_…
 *   { "steps": 7432, "calories": 2150, "weight": "98,4", "date": "2026-12-06" (optional) }
 * weight comes as text (as a Number field the Shortcut drops the decimal comma).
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
  if (values.steps === null && values.weight_kg === null && values.calories_kcal === null) {
    // Echo what came in, so the Shortcut's result shows why (e.g. 0 steps just after midnight).
    const raw = (v: unknown) => (v === undefined ? "missing" : typeof v === "string" || typeof v === "number" ? v : typeof v);
    return NextResponse.json({
      ok: true,
      day,
      saved: null,
      note: "Nothing to save yet: no steps, weight or calories above 0 for this day.",
      received: { steps: raw(body.steps), calories: raw(body.calories), weight: raw(body.weight) },
    });
  }
  try {
    const saved = await saveHealthDay(day, values);
    revalidatePath("/");
    revalidatePath("/health");
    revalidatePath("/goals");
    return NextResponse.json({ ok: true, day, saved });
  } catch (err) {
    console.error("health ingest:", err);
    return NextResponse.json({ error: "Couldn’t save." }, { status: 500 });
  }
}

/**
 * Body weight in kg from the Shortcut's text, e.g. "102,5", "102.5", "99,2545" or
 * "102,5 kg". A weight never has a thousands separator, so one comma or dot is
 * the decimal mark. Anything else, or outside 30–300 kg, is no weight.
 */
function weightKg(v: unknown): number | null {
  let n: number;
  if (typeof v === "number") n = v;
  else if (typeof v === "string") {
    const m = v.trim().match(/^(\d+)(?:[.,](\d+))?\s*(?:kg)?$/i);
    if (!m) return null;
    n = Number(`${m[1]}.${m[2] ?? "0"}`);
  } else return null;
  if (!Number.isFinite(n)) return null;
  n = Math.round(n * 10) / 10;
  return n >= 30 && n <= 300 ? n : null;
}
