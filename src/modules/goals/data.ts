import "server-only";
import { db, hasDatabase } from "@/lib/supabase";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { getHealthDays } from "@/modules/health/apple";
import { caloriesWeek, stepsWeek, weightTrend, type BodyDay } from "@/modules/health/body";
import { getTraining } from "@/modules/health/data";
import { plannedPerWeek, sessionsIn, type Logged } from "@/modules/health/training";
import { cycleMondays, cycleOf, measureCycleFor, mondayOf, monthStart, type CycleInfo } from "./cycles";
import { SAMPLE_CHECKS, SAMPLE_GOALS, SAMPLE_JOURNAL, SAMPLE_MEASURES, type GoalRow, type MeasureRow } from "./sample";
import { eur } from "@/lib/format";
import { JOURNAL_DAYS, type GoalView, type JournalEntry, type MeasureView, type WeekScore } from "./types";

export interface GoalsPage {
  today: string;
  cycle: CycleInfo;
  goals: GoalView[];
  /** The 12 weeks of the current cycle (cycle 1 while warming up). */
  weeks: WeekScore[];
  thisWeek: { done: number; total: number };
  isSample: boolean;
}

const applies = (m: MeasureRow, cycle: number) => m.from_cycle <= cycle && (m.to_cycle === null || m.to_cycle >= cycle);
const num = (n: number) => n.toLocaleString("nl-NL");
const shortDate = (ymd: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));

interface Facts {
  today: string;
  health: BodyDay[];
  checks: Set<string>; // `${measureId}|${period}`
  workouts: Logged[];
  invested: Map<string, number>; // month start → euros bought
  degiroAsOf: string | null;
  money: { total: number; asOf: string | null; hasSavings: boolean } | null;
}

async function loadFacts(sinceMonday: string): Promise<{ goals: GoalRow[]; measures: MeasureRow[]; targets: Map<string, string>; facts: Facts }> {
  const sb = db();
  const [goals, measures, targets, checks, trades, accounts, training, health] = await Promise.all([
    sb.from("goals").select("id,area,title,why,evidence,due,status,target_value,target_unit,sort").in("status", ["draft", "active"]).order("sort"),
    sb.from("goal_measures").select("id,goal_id,name,cadence,source,amount,from_cycle,to_cycle,sort").is("archived_at", null).order("sort"),
    sb.from("goal_cycle_targets").select("goal_id,cycle,target"),
    sb.from("goal_checks").select("measure_id,period").gte("period", addDays(sinceMonday, -31)),
    sb.from("portfolio_trades").select("traded_at,quantity,total_eur").gte("traded_at", monthStart(addDays(sinceMonday, -31))),
    sb.from("finance_accounts").select("kind,balance,balance_as_of,provider,synced_at"),
    getTraining().catch(() => null),
    getHealthDays(addDays(sinceMonday, -14)).catch((err) => (console.error(err), null)),
  ]);
  for (const r of [goals, measures, targets, checks]) if (r.error) throw new Error(`goals: ${r.error.message}`);

  const invested = new Map<string, number>();
  for (const t of trades.data ?? []) {
    if (Number(t.quantity) <= 0 || t.total_eur === null) continue;
    const m = monthStart(t.traded_at);
    invested.set(m, (invested.get(m) ?? 0) + Math.abs(Number(t.total_eur)));
  }
  const accs = (accounts.data ?? []).filter((a) => a.balance !== null && a.kind !== "crypto");
  const degiro = (accounts.data ?? []).find((a) => a.provider === "degiro");
  return {
    goals: (goals.data ?? []) as GoalRow[],
    measures: (measures.data ?? []).map((m) => ({ ...m, amount: m.amount === null ? null : Number(m.amount) })) as MeasureRow[],
    targets: new Map((targets.data ?? []).map((t) => [`${t.goal_id}|${t.cycle}`, t.target])),
    facts: {
      today: amsterdamYmd(new Date()),
      health: health?.days ?? [],
      checks: new Set((checks.data ?? []).map((c) => `${c.measure_id}|${c.period}`)),
      workouts: training?.workouts ?? [],
      invested,
      degiroAsOf: degiro?.synced_at ? amsterdamYmd(new Date(degiro.synced_at)) : null,
      money: accs.length
        ? {
            total: accs.reduce((s, a) => s + Number(a.balance), 0),
            asOf: accs.map((a) => a.balance_as_of as string | null).filter(Boolean).sort()[0] ?? null,
            hasSavings: accs.some((a) => a.kind === "savings"),
          }
        : null,
    },
  };
}

function weightProgress(health: BodyDay[], today: string): GoalView["progress"] {
  const w = weightTrend(health, today);
  if (w.average === null) return { current: NaN, asOf: null, note: "Your weight comes in once Apple Health is connected." };
  const kg1 = (n: number) => n.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return {
    current: w.average,
    asOf: w.latest?.day ?? null,
    note: w.change === null ? null : `${w.change <= 0 ? "−" : "+"}${kg1(Math.abs(w.change))} kg vs the week before`,
  };
}

/** Is a measure done for the period that holds `day`? */
function measureState(m: MeasureRow, day: string, f: Facts): Omit<MeasureView, "id" | "name" | "cadence" | "source"> {
  const period = m.cadence === "month" ? monthStart(day) : mondayOf(day);
  const ticked = f.checks.has(`${m.id}|${period}`);
  switch (m.source) {
    case "hevy_plan": {
      const planned = plannedPerWeek();
      const n = sessionsIn(f.workouts, period);
      return { period, done: planned > 0 && n >= planned, auto: true, tickable: false, detail: `${n} of ${planned} sessions` };
    }
    case "invested_month": {
      const amount = m.amount ?? 0;
      const got = f.invested.get(period) ?? 0;
      if (got >= amount && amount > 0) return { period, done: true, auto: true, tickable: false, detail: `${eur(got)} bought this month` };
      return {
        period,
        done: ticked,
        auto: false,
        tickable: true,
        detail: got > 0 ? `${eur(got)} of ${eur(amount)} so far` : `fills in from your DEGIRO upload${f.degiroAsOf ? ` (last ${shortDate(f.degiroAsOf)})` : ""}, or tick it`,
      };
    }
    case "calories": {
      const c = caloriesWeek(f.health, period, f.today, m.amount);
      if (!c.logged) return { period, done: ticked, auto: false, tickable: true, detail: "fills in from MyFitnessPal via Apple Health, or tick it" };
      if (c.budget === null) return { period, done: ticked, auto: false, tickable: true, detail: "set your daily calorie target on Health" };
      return {
        period,
        done: c.within,
        auto: true,
        tickable: false,
        detail: `${num(c.eaten)} of ${num(c.budget)} kcal over ${c.logged} logged ${c.logged === 1 ? "day" : "days"}${c.logged < c.counted - 1 ? `, ${c.counted - c.logged} not logged` : ""}`,
      };
    }
    case "steps": {
      const s = stepsWeek(f.health, period, f.today);
      const goal = m.amount ?? 7000;
      if (s.average === null) return { period, done: ticked, auto: false, tickable: true, detail: "fills in from Apple Health, or tick it" };
      return { period, done: s.average >= goal, auto: true, tickable: false, detail: `${num(Math.round(s.average))} a day on average` };
    }
    default:
      return { period, done: ticked, auto: false, tickable: true, detail: null };
  }
}

function weekScore(goals: GoalRow[], measures: MeasureRow[], monday: string, f: Facts): { done: number; total: number } {
  const active = new Set(goals.filter((g) => g.status === "active").map((g) => g.id));
  const cycle = measureCycleFor(monday);
  let done = 0;
  let total = 0;
  for (const m of measures) {
    if (!active.has(m.goal_id) || m.cadence !== "week" || !applies(m, cycle)) continue;
    total++;
    if (measureState(m, monday, f).done) done++;
  }
  return { done, total };
}

export async function getGoalsPage(now = new Date()): Promise<GoalsPage> {
  const today = amsterdamYmd(now);
  const cycle = cycleOf(today);
  const thisMonday = mondayOf(today);
  const mondays = cycleMondays(Math.max(1, cycle.cycle));

  const sample = !hasDatabase();
  const { goals, measures, targets, facts } = sample
    ? {
        goals: SAMPLE_GOALS,
        measures: SAMPLE_MEASURES,
        targets: new Map(SAMPLE_GOALS.map((g) => [`${g.id}|1`, g.sampleTarget])),
        facts: {
          today,
          health: (await getHealthDays(addDays(thisMonday, -14))).days,
          checks: SAMPLE_CHECKS(thisMonday, monthStart(today)),
          workouts: (await getTraining(now).catch(() => null))?.workouts ?? [],
          invested: new Map<string, number>(),
          degiroAsOf: null,
          money: { total: 14_250, asOf: today, hasSavings: true },
        } satisfies Facts,
      }
    : await loadFacts(cycle.cycle === 0 ? thisMonday : mondays[0]);

  const measureCycle = measureCycleFor(thisMonday);
  const views: GoalView[] = goals.map((g) => ({
    id: g.id,
    area: g.area,
    title: g.title,
    why: g.why,
    evidence: g.evidence,
    due: g.due,
    status: g.status,
    targetValue: g.target_value === null ? null : Number(g.target_value),
    targetUnit: g.target_unit,
    cycleTarget: targets.get(`${g.id}|${measureCycle}`) ?? null,
    progress:
      g.target_unit === "eur" && facts.money
        ? {
            current: facts.money.total,
            asOf: facts.money.asOf,
            note: facts.money.hasSavings ? null : "Your ING savings account isn’t in LifeOS yet, so this is low.",
          }
        : g.target_unit === "kg"
          ? weightProgress(facts.health, today)
          : null,
    measures: measures
      .filter((m) => m.goal_id === g.id && applies(m, measureCycle))
      .map((m) => ({ id: m.id, name: m.name, cadence: m.cadence, source: m.source, ...measureState(m, today, facts) })),
  }));

  const weeks: WeekScore[] = mondays.map((monday) => {
    if (monday > thisMonday) return { monday, score: null, current: false };
    const s = weekScore(goals, measures, monday, facts);
    return { monday, score: s.total ? s.done / s.total : null, current: monday === thisMonday };
  });

  return { today, cycle, goals: views, weeks, thisWeek: weekScore(goals, measures, thisMonday, facts), isSample: sample };
}

/* ---------- Journal ---------- */

export interface JournalPage {
  today: string;
  /** The days you can still write (today first), with what's saved. */
  open: JournalEntry[];
  /** Saved entries, newest first (last 60 days). */
  history: JournalEntry[];
  isSample: boolean;
}

const empty = (day: string): JournalEntry => ({ day, mood: null, energy: null, win: "", obstacle: "", note: "" });
export const isWritten = (e: JournalEntry) => e.mood !== null || e.energy !== null || !!(e.win || e.obstacle || e.note);

export async function getJournal(now = new Date()): Promise<JournalPage> {
  const today = amsterdamYmd(now);
  const openDays = Array.from({ length: JOURNAL_DAYS }, (_, i) => addDays(today, -i));
  let rows: JournalEntry[];
  if (!hasDatabase()) rows = SAMPLE_JOURNAL(today);
  else {
    const { data, error } = await db()
      .from("journal_entries")
      .select("day,mood,energy,win,obstacle,note")
      .gte("day", addDays(today, -60))
      .order("day", { ascending: false });
    if (error) throw new Error(`journal: ${error.message}`);
    rows = (data ?? []) as JournalEntry[];
  }
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return {
    today,
    open: openDays.map((d) => byDay.get(d) ?? empty(d)),
    history: rows.filter(isWritten),
    isSample: !hasDatabase(),
  };
}

/* ---------- For the goal coach (Sunday review, chat) ---------- */

export interface GoalWeekFacts {
  week: { monday: string; sunday: string; cycle: number; cycle_week: number; warm_up: boolean };
  goals: {
    area: string;
    title: string;
    status: string;
    why: string;
    evidence: string;
    due: string;
    target: string | null;
    this_cycle_target: string | null;
    progress: { current: number | null; as_of: string | null; note: string | null } | null;
    measures: { name: string; cadence: string; done: boolean; filled_by_lifeos: boolean; detail: string | null }[];
  }[];
  /** Share of weekly actions done (active goals only), oldest first. */
  scores: { monday: string; done: number; total: number }[];
}

/**
 * Goals and their measures as they stood for one week (Monday), plus the
 * scores of the weeks before it. Measures that count per month use the month
 * of that week's Sunday.
 */
export async function getGoalWeekFacts(monday: string, weeksBack = 4): Promise<GoalWeekFacts> {
  const sunday = addDays(monday, 6);
  const cycle = cycleOf(monday);
  const { goals, measures, targets, facts } = await loadFacts(addDays(monday, -7 * weeksBack));
  const mc = measureCycleFor(monday);
  return {
    week: { monday, sunday, cycle: cycle.cycle, cycle_week: cycle.week, warm_up: cycle.cycle === 0 },
    goals: goals.map((g) => {
      const progress =
        g.target_unit === "eur" && facts.money
          ? { current: Math.round(facts.money.total), as_of: facts.money.asOf, note: facts.money.hasSavings ? null : "ING savings account not in LifeOS yet, so this is low" }
          : g.target_unit === "kg"
            ? (() => {
                const p = weightProgress(facts.health, sunday < facts.today ? addDays(sunday, 1) : facts.today);
                return { current: Number.isNaN(p!.current) ? null : Math.round(p!.current * 10) / 10, as_of: p!.asOf, note: p!.note };
              })()
            : null;
      return {
        area: g.area,
        title: g.title,
        status: g.status,
        why: g.why,
        evidence: g.evidence,
        due: g.due,
        target: g.target_value === null ? null : `${Number(g.target_value)} ${g.target_unit === "eur" ? "EUR" : "kg"}`,
        this_cycle_target: targets.get(`${g.id}|${mc}`) ?? null,
        progress,
        measures: measures
          .filter((m) => m.goal_id === g.id && applies(m, mc))
          .map((m) => {
            const s = measureState(m, m.cadence === "month" ? sunday : monday, facts);
            return { name: m.name, cadence: m.cadence, done: s.done, filled_by_lifeos: s.auto, detail: s.detail };
          }),
      };
    }),
    scores: Array.from({ length: weeksBack + 1 }, (_, i) => addDays(monday, -7 * (weeksBack - i))).map((m) => ({
      monday: m,
      ...weekScore(goals, measures, m, facts),
    })),
  };
}
