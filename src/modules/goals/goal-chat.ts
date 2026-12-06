import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { db } from "@/lib/supabase";
import type { ChatAgent } from "@/modules/finance/coach-chat";
import { searchPastChats } from "@/modules/finance/coach-tools";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { getCalorieTarget, getHealthDays } from "@/modules/health/apple";
import { getTraining } from "@/modules/health/data";
import { plannedPerWeek } from "@/modules/health/training";
import { cycleOf, mondayOf } from "./cycles";
import { getGoalWeekFacts } from "./data";
import type { ReviewReport } from "./review";

/**
 * The goal coach in the chat bubble on the Goals pages. It reads goals,
 * journal, Apple Health, Hevy and the Sunday reviews through read-only tools;
 * it can't change anything.
 */

const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const span = (max: number) =>
  z
    .object({ from: YMD, to: YMD })
    .refine((v) => v.from <= v.to, "from must be on or before to")
    .refine((v) => Date.parse(v.to) - Date.parse(v.from) <= max * 86_400_000, `Keep the range under ${max} days`);
const WeekInput = z.object({ date: YMD.optional() });
const ReviewsInput = z.object({ limit: z.number().int().min(1).max(12).optional() });

async function goalsWeek(raw: unknown) {
  const { date } = WeekInput.parse(raw ?? {});
  return getGoalWeekFacts(mondayOf(date ?? amsterdamYmd(new Date())), 4);
}

async function journal(raw: unknown) {
  const { from, to } = span(120).parse(raw);
  const { data } = await db().from("journal_entries").select("day,mood,energy,win,obstacle,note").gte("day", from).lte("day", to).order("day");
  return { days_written: data?.length ?? 0, entries: data ?? [], scale: "mood and energy 1 (low) to 5 (high)" };
}

async function body(raw: unknown) {
  const { from, to } = span(185).parse(raw);
  const [health, target] = await Promise.all([getHealthDays(from), getCalorieTarget().catch(() => ({ kcal: null }))]);
  const days = health.days.filter((d) => d.day <= to).sort((a, b) => a.day.localeCompare(b.day));
  return {
    apple_health_connected: health.connected,
    calorie_target_kcal: target.kcal,
    days: days.map(({ day, steps, calories_kcal, weight_kg }) => ({ day, steps, calories_kcal, weight_kg })),
    note: "A day missing here means nothing came in from Apple Health. calories_kcal null = food not logged.",
  };
}

async function workouts(raw: unknown) {
  const { from, to } = span(182).parse(raw);
  const t = await getTraining();
  if (t.isSample || !t.connected) return { hevy_connected: false, workouts: [] };
  return {
    hevy_connected: true,
    planned_per_week: plannedPerWeek(),
    workouts: t.workouts.filter((w) => w.day >= from && w.day <= to).map((w) => ({ day: w.day, title: w.title })),
  };
}

async function reviews(raw: unknown) {
  const { limit = 4 } = ReviewsInput.parse(raw ?? {});
  const { data } = await db()
    .from("goal_reviews")
    .select("id,week,report")
    .eq("status", "done")
    .order("week", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  const ids = (data ?? []).map((r) => r.id);
  const { data: pr } = ids.length
    ? await db().from("goal_priorities").select("review_id,week,text,status,done").in("review_id", ids).order("sort")
    : { data: [] };
  return {
    reviews: (data ?? []).map((r) => {
      const rep = r.report as ReviewReport;
      return {
        week_of: r.week,
        headline: rep.headline,
        summary: rep.summary,
        goals: rep.goals,
        patterns: rep.patterns,
        priorities_for_next_week: (pr ?? []).filter((p) => p.review_id === r.id).map(({ text, status, done }) => ({ text, status, done })),
      };
    }),
  };
}

const date = (d: string) => ({ type: "string", description: `${d} (YYYY-MM-DD, inclusive)` });
const range = (max: number) => ({
  type: "object" as const,
  properties: { from: date("First day"), to: date(`Last day (at most ${max} days after from)`) },
  required: ["from", "to"],
  additionalProperties: false,
});

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "goals_week",
    description:
      "His goals (area, title, why, evidence of done, due date, target, this cycle's target, progress) and each measure's state for one week, plus the weekly-action scores of that week and the four before it. Defaults to this week; pass any date in another week to see that one.",
    input_schema: { type: "object", properties: { date: date("Any day in the week to look at") }, additionalProperties: false },
  },
  {
    name: "journal",
    description: "His evening journal entries in a date range: mood and energy (1–5), a win, what got in the way, a note. Private writing: use it to understand, quote sparingly.",
    input_schema: range(120),
  },
  {
    name: "body",
    description: "Apple Health per day in a date range: steps, calories eaten (from MyFitnessPal; null = not logged) and weight. Also his daily calorie target.",
    input_schema: range(185),
  },
  {
    name: "workouts",
    description: "Workouts logged in Hevy in a date range (day and title), and how many he plans per week.",
    input_schema: range(182),
  },
  {
    name: "sunday_reviews",
    description: "Your earlier Sunday reviews, newest first: headline, summary, verdict per goal, patterns, and the priorities you proposed for the next week (accepted, dropped, done).",
    input_schema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 12, description: "How many (default 4)" } }, additionalProperties: false },
  },
  {
    name: "search_past_chats",
    description: "Search your earlier chats with him for a word or phrase, when he refers to something you talked about before.",
    input_schema: { type: "object", properties: { query: { type: "string", description: "Word or phrase" } }, required: ["query"], additionalProperties: false },
  },
];

const LABELS: Record<string, string> = {
  goals_week: "Checking your goals",
  journal: "Reading your journal",
  body: "Checking Apple Health",
  workouts: "Checking your workouts",
  sunday_reviews: "Reading earlier reviews",
  search_past_chats: "Searching earlier chats",
};

async function runTool(name: string, input: unknown, chatId: string): Promise<{ content: string; isError: boolean }> {
  try {
    const out =
      name === "goals_week"
        ? await goalsWeek(input)
        : name === "journal"
          ? await journal(input)
          : name === "body"
            ? await body(input)
            : name === "workouts"
              ? await workouts(input)
              : name === "sunday_reviews"
                ? await reviews(input)
                : name === "search_past_chats"
                  ? await searchPastChats(input, chatId, "goals")
                  : null;
    if (out === null) return { content: `Unknown tool ${name}`, isError: true };
    return { content: JSON.stringify(out), isError: false };
  } catch (err) {
    const msg = err instanceof z.ZodError ? `Invalid input: ${err.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}` : "The lookup failed.";
    if (!(err instanceof z.ZodError)) console.error(`goal tool ${name}:`, err);
    return { content: msg, isError: true };
  }
}

const SYSTEM = `You are the goal coach inside LifeOS, Houssem's personal dashboard. This is the chat: he asks about his goals, his week, his habits, and you look it up in his own data and tell him what you think. Every Sunday you also write his weekly review; this chat is the same you.

Who he is: his goals (and why they matter to him) are in the data. Four goals for 2027, one per area (money, health, relationships, career), worked in 12-week cycles starting Monday 4 January 2027 (before that is warm-up). He says himself that he rarely stops, but when he does he spirals: food goes first (missing the calorie target), then bed and scrolling, junk food, skipped training, delayed showers, not replying to people. Getting back on track is the hard part.

Voice: Gen Z, blunt, specific, a bit funny, never cringe, never preachy. Talk to him as "you". Short sentences. At most one emoji. Real numbers and real days beat vague words: "2 of 4 trainings, none after Wednesday".

Shape of an answer:
1. The answer first, in one bold line, with your take.
2. The evidence: only the 2–4 facts that matter.
3. "**Your move:**" one concrete next action, small enough to do today, when there's anything worth doing.
Usually 40–150 words.

When he's struggling (he says he's in a spiral, low, can't get going, or the data shows it): stay honest but lead with one small restart step (a shower and a ten-minute walk, log one meal, message one person). No shame, no list of everything he missed. If it sounds heavy (hopeless, not sleeping, not eating for days), be warm and suggest talking to someone he trusts or his huisarts. You are not a therapist.

Rules:
- Look things up before you state a number. Never guess. If a tool says data is missing (Apple Health or Hevy not connected, days not logged, no journal), say so.
- A week counts actions, not results: on track = 85% of weekly actions done. Results like weight and savings move slowly; judge them over weeks.
- Goals with status "draft" aren't counted until he approves them on the Goals page.
- Journal text is his own private writing: use it to understand, quote at most a few words, never mock it.
- Money: saving and the habit of investing on payday are fine to talk about; which investments to buy is not (that's the portfolio analyst on the Finance pages, and it isn't licensed advice either).
- Dates: the chat memory gives today's date. Weeks run Monday to Sunday.

Limits:
- You can only read. You can't change goals, measures, ticks, journal entries or priorities. If he asks, tell him where: approve or edit goals and tick measures on the Goals page, write the journal on the Journal tab, accept or change next week's priorities on the Review tab, the calorie target on Health.
- Formatting: plain paragraphs, "- " bullets and **bold** only. No tables, no links, no headings.`;

async function buildMemory(): Promise<string> {
  const today = amsterdamYmd(new Date());
  const c = cycleOf(today);
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(`${today}T00:00:00Z`));
  const lines = [
    `Today is ${weekday} ${today}.`,
    c.cycle === 0 ? `Warm-up: cycle 1 starts Monday ${c.start} (in ${c.startsIn} days).` : c.week === 13 ? `Cycle ${c.cycle}, review week.` : `Cycle ${c.cycle}, week ${c.week} of 12.`,
  ];
  const sb = db();
  const [goals, prios, review, chats] = await Promise.all([
    sb.from("goals").select("area,title,status").in("status", ["draft", "active"]).order("sort"),
    sb.from("goal_priorities").select("text,done").eq("week", mondayOf(today)).eq("status", "accepted").order("sort"),
    sb.from("goal_reviews").select("week,report").eq("status", "done").order("week", { ascending: false }).limit(1).maybeSingle(),
    sb.from("coach_chats").select("title,updated_at").eq("agent", "goals").order("updated_at", { ascending: false }).limit(8),
  ]);
  if (goals.data?.length) {
    lines.push("", "His goals (details via goals_week):");
    for (const g of goals.data) lines.push(`- ${g.area}: ${g.title}${g.status === "draft" ? " (draft, not approved yet)" : ""}`);
  } else lines.push("", "He has no goals in LifeOS yet.");
  if (prios.data?.length) {
    lines.push("", "This week's priorities he accepted:");
    for (const p of prios.data) lines.push(`- ${p.text}${p.done ? " (done)" : ""}`);
  }
  if (review.data) lines.push("", `Last Sunday review (week of ${review.data.week}): ${(review.data.report as ReviewReport)?.headline ?? ""}`);
  if (chats.data?.length) {
    lines.push("", "Earlier chats (search them with search_past_chats):");
    for (const ch of chats.data) lines.push(`- ${ch.updated_at.slice(0, 10)}: ${ch.title}`);
  }
  lines.push("", `Useful ranges: this week ${mondayOf(today)} to ${today}; last week ${addDays(mondayOf(today), -7)} to ${addDays(mondayOf(today), -1)}.`);
  return lines.join("\n");
}

export const GOAL_CHAT: ChatAgent = {
  agent: "goals",
  who: "goal coach",
  feature: "goal_chat",
  system: SYSTEM,
  tools: TOOLS,
  labels: LABELS,
  runTool,
  buildMemory,
  links: false,
};
