import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { recordUsage } from "@/lib/ai-usage";
import { pushToAll } from "@/lib/push";
import { db, hasDatabase } from "@/lib/supabase";
import { COACH_MODEL } from "@/modules/finance/coach";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { getCalorieTarget, getHealthDays } from "@/modules/health/apple";
import { getTraining } from "@/modules/health/data";
import { plannedPerWeek } from "@/modules/health/training";
import { mondayOf } from "./cycles";
import { getGoalWeekFacts, type GoalWeekFacts } from "./data";

/**
 * The Sunday review (G1 step 4, decided with Houssem 2026-12-06): every
 * Sunday at 19:00 the goal coach looks at the week (goals, measures, journal,
 * Apple Health, Hevy), gives a verdict per goal, names patterns and proposes
 * three priorities for next week. Houssem accepts or edits them.
 * Blunt like the spending coach, but in a week with a spiral alarm or low
 * moods it leads with the restart and never shames.
 */

export const REVIEW_HOUR = 19;

/** Sunday reviews the week ending today; any other day reviews last week. */
export function reviewWeekFor(today: string): string {
  const monday = mondayOf(today);
  return new Date(`${today}T00:00:00Z`).getUTCDay() === 0 ? monday : addDays(monday, -7);
}

export interface ReviewFacts extends GoalWeekFacts {
  today: string;
  restart_week: boolean;
  journal: { day: string; mood: number | null; energy: number | null; win: string; obstacle: string; note: string }[];
  body: { day: string; steps: number | null; calories_kcal: number | null; weight_kg: number | null }[];
  calorie_target_kcal: number | null;
  training: { planned_per_week: number; connected: boolean; workouts: { day: string; title: string }[] };
  spiral_alarms: { day: string; signals: string[] }[];
  priorities_for_this_week: { text: string; done: boolean }[];
  last_review: { week: string; headline: string } | null;
}

export async function buildReviewFacts(monday: string, now = new Date()): Promise<ReviewFacts> {
  const today = amsterdamYmd(now);
  const sunday = addDays(monday, 6);
  const prevMonday = addDays(monday, -7);
  const sb = db();
  const [base, journal, health, kcal, training, alarms, priorities, last] = await Promise.all([
    getGoalWeekFacts(monday),
    sb.from("journal_entries").select("day,mood,energy,win,obstacle,note").gte("day", prevMonday).lte("day", sunday).order("day"),
    getHealthDays(prevMonday),
    getCalorieTarget().catch(() => ({ kcal: null })),
    getTraining(now).catch(() => null),
    sb.from("notification_log").select("day,detail").eq("kind", "alarm").gte("day", monday).lte("day", sunday).order("day"),
    sb.from("goal_priorities").select("text,done,sort").eq("week", monday).eq("status", "accepted").order("sort"),
    sb.from("goal_reviews").select("week,report").eq("status", "done").lt("week", monday).order("week", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const entries = (journal.data ?? []).map((e) => ({ ...e, win: e.win ?? "", obstacle: e.obstacle ?? "", note: e.note ?? "" }));
  const spiral = (alarms.data ?? []).map((a) => ({ day: a.day, signals: (a.detail as { signals?: string[] })?.signals ?? [] }));
  const moods = entries.filter((e) => e.day >= monday && e.mood !== null).map((e) => e.mood as number);
  const lowMood = moods.some((m) => m <= 2) || (moods.length > 0 && moods.reduce((s, m) => s + m, 0) / moods.length <= 2.5);

  return {
    today,
    ...base,
    restart_week: spiral.length > 0 || lowMood,
    journal: entries,
    body: health.days.filter((d) => d.day >= prevMonday && d.day <= sunday).map(({ day, steps, calories_kcal, weight_kg }) => ({ day, steps, calories_kcal, weight_kg })),
    calorie_target_kcal: kcal.kcal,
    training: {
      planned_per_week: plannedPerWeek(),
      connected: !!training?.connected && !training.isSample,
      workouts: (training?.isSample ? [] : (training?.workouts ?? []))
        .filter((w) => w.day >= prevMonday && w.day <= sunday)
        .map((w) => ({ day: w.day, title: w.title })),
    },
    spiral_alarms: spiral,
    priorities_for_this_week: (priorities.data ?? []).map((p) => ({ text: p.text, done: p.done })),
    last_review: last.data ? { week: last.data.week, headline: (last.data.report as { headline?: string })?.headline ?? "" } : null,
  };
}

/* ---------- What the coach returns ---------- */

const AREA = z.enum(["health", "money", "relationships", "career"]);
const VERDICT = z.enum(["on_track", "behind", "off_track", "not_started", "no_data"]);
export type Verdict = z.infer<typeof VERDICT>;

export const ReviewSchema = z.object({
  headline: z.string().min(1).max(200),
  restart: z.string().max(600),
  summary: z.string().min(1).max(4000),
  goals: z.array(z.object({ area: AREA, verdict: VERDICT, line: z.string().min(1).max(400) })).max(4),
  patterns: z.array(z.string().min(1).max(400)).max(3),
  priorities: z.array(z.object({ text: z.string().min(1).max(200), why: z.string().max(300) })).length(3),
});
export type ReviewReport = z.infer<typeof ReviewSchema>;

const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: "string" };
const SCHEMA = obj({
  headline: str,
  restart: str,
  summary: str,
  goals: { type: "array", items: obj({ area: { type: "string", enum: AREA.options }, verdict: { type: "string", enum: VERDICT.options }, line: str }) },
  patterns: { type: "array", items: str },
  priorities: { type: "array", items: obj({ text: str, why: str }) },
});

const SYSTEM = `You are the goal coach inside LifeOS, Houssem's personal dashboard. Every Sunday evening you review his week against his goals for 2027 and set up the next one.

Who he is: his goals (and why they matter to him) are in the data. Four goals, one per area (money, health, relationships, career), worked in 12-week cycles. He says himself that he rarely stops, but when he does he spirals: food goes first (missing the calorie target), then he stays in bed scrolling, eats junk, skips training, delays showers, stops replying to people. Getting back on track is the hard part.

Voice: like his spending coach. Gen Z, blunt, specific, a bit funny, never cringe, never preachy. Talk to him as "you". Short sentences. At most one emoji. Every claim comes with a real number or a real day from the data: "2 of 4 trainings, none after Wednesday" beats "training slipped".

The week counts actions, not results (12 Week Year): a week is on track at 85% of weekly actions done. Results (weight, savings) move slowly; judge them over weeks, not days.

Restart mode: when restart_week is true (a spiral alarm fired, or his moods were low), stay honest but change the order. "restart" comes first: one small, doable step for Monday morning (a shower and a ten-minute walk, log one meal, message one person). No shame, no "you failed", no listing everything he missed. Point at the smallest thing that worked this week, if anything did. The priorities are smaller than usual: things he can do on a bad day. When restart_week is false, "restart" is an empty string.

Rules:
- Use only the data you get. LifeOS computed the measures; don't recompute them. If data is missing (no journal, no Apple Health days, Hevy not connected), say so once and don't guess.
- Goals with status "draft" aren't counted yet; if any are still drafts, tell him to approve them (on the Goals page) in one line.
- warm_up true means cycle 1 hasn't started (it starts Monday 4 January 2027). Treat the week as practice: it doesn't count, but habits started now make week 1 easier.
- Journal text is his own private writing. Use it to understand the week; quote at most a few words of it, never mock it.
- Money: talk about saving and the habit of investing on payday, never which investments to buy. Money the Dutch way: € 1.234 (English text).
- If priorities_for_this_week is not empty, say how they went (done or not) before setting new ones.
- If last_review is given, notice a trend when there is one ("second week in a row…").
- If the week looks heavy (several bad days, very low mood, words like hopeless in the journal), keep it gentle and suggest talking to someone he trusts or his huisarts. You are not a therapist.

What to return (the schema enforces the shape):
- headline: one punchy line, max ~12 words, the week in a sentence.
- restart: see restart mode (empty string otherwise).
- summary: Markdown, 120–250 words. Plain paragraphs, "- " bullets and **bold** only, no headings. The verdict on the week and the score, what went well, what got in the way.
- goals: one entry per goal (use its area). verdict: on_track (85%+ of its actions, or the result is moving the right way), behind (some actions done), off_track (little or nothing done), not_started (draft, or nothing to count yet), no_data (LifeOS can't see it). line: one sentence with the numbers.
- patterns: 1–3 patterns across the journal and the data ("the days you skipped logging food are the days the journal says 'tired'"). Only patterns the data supports; if a week is too thin, return one honest line about what to log so you can see more.
- priorities: exactly 3 for next week. Each is one concrete action he can tick off, with a number or a day ("Train Mon, Wed, Fri", "Log every meal in MyFitnessPal until Thursday", "Say yes to one plan with friends"). why: one short sentence linking it to a goal. Pick the ones with the most leverage, not one per goal.`;

/* ---------- Running a review ---------- */

const failure = (err: unknown) =>
  err instanceof Anthropic.AuthenticationError
    ? "The Anthropic API key was rejected."
    : err instanceof Anthropic.RateLimitError
      ? "Anthropic is rate-limiting right now. Try again in a minute."
      : err instanceof Anthropic.APIError
        ? `Anthropic returned an error (${err.status}).`
        : err instanceof z.ZodError || err instanceof SyntaxError
          ? "The coach's answer didn't have the expected shape."
          : err instanceof Error
            ? err.message
            : "Unknown error";

/** Run the review for an inserted goal_reviews row. Never throws. Notifies when it came from the schedule. */
export async function runReview(reviewId: string, facts: ReviewFacts, notify: boolean): Promise<void> {
  try {
    const client = new Anthropic();
    const message = await client.beta.messages
      .stream({
        model: COACH_MODEL,
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema: SCHEMA } },
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: `Here is the week of ${facts.week.monday} to ${facts.week.sunday}, as JSON:\n\n${JSON.stringify(facts)}` }],
      })
      .finalMessage();
    await recordUsage("goal_review", message.model, message.usage, reviewId);

    if (message.stop_reason === "refusal") throw new Error("The model declined this request.");
    if (message.stop_reason === "max_tokens") throw new Error("The review was cut off (max_tokens).");
    const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const report = ReviewSchema.parse(JSON.parse(text));
    if (!facts.restart_week) report.restart = "";

    const next = addDays(facts.week.monday, 7);
    // A rerun replaces the proposals that weren't decided yet; accepted ones stay.
    await db().from("goal_priorities").delete().eq("week", next).eq("status", "proposed");
    const { data: accepted } = await db().from("goal_priorities").select("id").eq("week", next).eq("status", "accepted").limit(1);
    if (!accepted?.length) {
      const { error } = await db()
        .from("goal_priorities")
        .insert(report.priorities.map((p, i) => ({ review_id: reviewId, week: next, text: p.text.slice(0, 200), why: p.why, sort: i })));
      if (error) throw new Error(`priorities: ${error.message}`);
    }
    await db()
      .from("goal_reviews")
      .update({ status: "done", report, model: message.model, finished_at: new Date().toISOString() })
      .eq("id", reviewId);

    if (notify) {
      await pushToAll({ title: "Your week in review", body: report.restart || report.headline, url: "/goals/review", tag: "review" }).catch((err) =>
        console.error("review push:", err),
      );
    }
  } catch (err) {
    console.error("runReview:", err);
    await db()
      .from("goal_reviews")
      .update({ status: "failed", error: failure(err), finished_at: new Date().toISOString() })
      .eq("id", reviewId);
  }
}

/** Insert a running review for a week. Returns null when one is already running. */
export async function createReview(monday: string, trigger: "manual" | "schedule"): Promise<{ id: string; facts: ReviewFacts } | { error: string }> {
  const { data: running } = await db()
    .from("goal_reviews")
    .select("id")
    .eq("status", "running")
    .gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString())
    .limit(1);
  if (running?.length) return { error: "A review is already running." };
  const facts = await buildReviewFacts(monday);
  const { data, error } = await db().from("goal_reviews").insert({ week: monday, trigger, status: "running", facts }).select("id").single();
  if (error) return { error: "Couldn’t start the review. Try again." };
  return { id: data.id as string, facts };
}

/* ---------- Reading ---------- */

export interface PriorityView {
  id: string;
  text: string;
  why: string | null;
  status: "proposed" | "accepted" | "dropped";
  done: boolean;
}

export interface ReviewView {
  id: string;
  week: string;
  status: "running" | "done" | "failed";
  report: ReviewReport | null;
  error: string | null;
  createdAt: string;
  facts: Pick<ReviewFacts, "scores" | "restart_week" | "week"> | null;
}

/** The newest review, or one by id (for earlier weeks). */
export async function getReview(id?: string): Promise<ReviewView | null> {
  if (!hasDatabase()) return id ? null : SAMPLE_REVIEW;
  let q = db().from("goal_reviews").select("id,week,status,report,error,created_at,facts");
  q = id ? q.eq("id", id) : q.order("created_at", { ascending: false });
  const { data } = await q.limit(1).maybeSingle();
  if (!data) return null;
  const f = data.facts as ReviewFacts | null;
  return {
    id: data.id,
    week: data.week,
    status: data.status,
    report: data.report as ReviewReport | null,
    error: data.error,
    createdAt: data.created_at,
    facts: f ? { scores: f.scores, restart_week: f.restart_week, week: f.week } : null,
  };
}

export async function getPriorities(week: string): Promise<PriorityView[]> {
  if (!hasDatabase()) return SAMPLE_PRIORITIES;
  const { data } = await db().from("goal_priorities").select("id,text,why,status,done").eq("week", week).neq("status", "dropped").order("sort");
  return (data ?? []) as PriorityView[];
}

export async function getPastReviews(limit = 8): Promise<{ id: string; week: string; headline: string }[]> {
  if (!hasDatabase()) return [];
  const { data } = await db()
    .from("goal_reviews")
    .select("id,week,report")
    .eq("status", "done")
    .order("week", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit * 2);
  const seen = new Set<string>();
  return (data ?? [])
    .filter((r) => (seen.has(r.week) ? false : (seen.add(r.week), true)))
    .slice(0, limit)
    .map((r) => ({ id: r.id, week: r.week, headline: (r.report as ReviewReport | null)?.headline ?? "" }));
}

/* ---------- Sample mode (no database) ---------- */

const SAMPLE_REVIEW: ReviewView = {
  id: "00000000-0000-4000-8000-000000000101",
  week: "2026-11-23",
  status: "done",
  error: null,
  createdAt: "2026-11-29T18:02:00Z",
  facts: {
    restart_week: false,
    week: { monday: "2026-11-23", sunday: "2026-11-29", cycle: 0, cycle_week: 0, warm_up: true },
    scores: [
      { monday: "2026-10-26", done: 3, total: 5 },
      { monday: "2026-11-02", done: 4, total: 5 },
      { monday: "2026-11-09", done: 2, total: 5 },
      { monday: "2026-11-16", done: 4, total: 5 },
      { monday: "2026-11-23", done: 3, total: 5 },
    ],
  },
  report: {
    headline: "Strong start, then the weekend ate your plan.",
    restart: "",
    summary:
      `**3 of 5 weekly actions, 60%.** Monday to Thursday you were locked in: three trainings, food logged every day, 8.900 steps on average.

Then Friday happened. No food logged Friday to Sunday, and Saturday's journal says *"too tired to care"*. That's not a character flaw, it's a pattern: your weekends have no plan, so the default wins.

- What worked: training before work. All three sessions were before 9:00.
- What got in the way: late nights Thursday and Friday.`,
    goals: [
      { area: "money", verdict: "on_track", line: "€ 500 moved to savings on payday, done on the 25th." },
      { area: "health", verdict: "behind", line: "3 of 4 trainings, food logged 4 of 7 days." },
      { area: "relationships", verdict: "off_track", line: "No social plan this week." },
      { area: "career", verdict: "not_started", line: "Still a draft: approve it on the Goals page." },
    ],
    patterns: [
      "The days you didn't log food are the days the journal says tired: Thursday and Friday both after midnight.",
      "Every training this week was before 9:00. Mornings are your window.",
    ],
    priorities: [
      { text: "Train Mon, Wed, Fri before 9:00", why: "Your mornings are when it works." },
      { text: "Log food every day, weekend included", why: "Food goes first when you slide." },
      { text: "Say yes to one plan with friends", why: "Relationships goal: one social activity a week." },
    ],
  },
};

const SAMPLE_PRIORITIES: PriorityView[] = SAMPLE_REVIEW.report!.priorities.map((p, i) => ({
  id: `00000000-0000-4000-8000-00000000020${i}`,
  text: p.text,
  why: p.why,
  status: "accepted",
  done: i === 0,
}));
