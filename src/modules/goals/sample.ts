import { addDays } from "@/modules/habits/streak";
import type { Area, Cadence, JournalEntry, Source } from "./types";

/** Rows as stored (also used for the sample data in local dev without a database). */
export interface GoalRow {
  id: string;
  area: Area;
  title: string;
  why: string;
  evidence: string;
  due: string;
  status: "draft" | "active";
  target_value: number | null;
  target_unit: "eur" | "kg" | null;
  sort: number;
}

export interface MeasureRow {
  id: string;
  goal_id: string;
  name: string;
  cadence: Cadence;
  source: Source;
  amount: number | null;
  from_cycle: number;
  to_cycle: number | null;
  sort: number;
}

// Example goals for local dev. Deliberately not Houssem's own (those live only in the database).
export const SAMPLE_GOALS: (GoalRow & { sampleTarget: string })[] = [
  { id: "00000000-0000-4000-8000-00000000a001", area: "money", title: "€ 25.000 saved and invested", why: "A buffer so a bad month never becomes a crisis.", evidence: "All accounts on 31 Dec", due: "2027-12-31", status: "active", target_value: 25000, target_unit: "eur", sort: 0, sampleTarget: "€ 17.000 or more by 28 March" },
  { id: "00000000-0000-4000-8000-00000000a002", area: "health", title: "Run a half marathon under 2 hours", why: "To prove to myself I can train for something long.", evidence: "Official race time", due: "2027-10-10", status: "active", target_value: null, target_unit: null, sort: 1, sampleTarget: "Run 10 km without stopping" },
  { id: "00000000-0000-4000-8000-00000000a003", area: "relationships", title: "See friends every week", why: "I drift away from people when work gets busy.", evidence: "A plan with friends each week", due: "2027-12-31", status: "draft", target_value: null, target_unit: null, sort: 2, sampleTarget: "Plans in 12 of 12 weeks" },
  { id: "00000000-0000-4000-8000-00000000a004", area: "career", title: "Finish a data course", why: "Better tools for my work.", evidence: "Certificate", due: "2027-06-30", status: "draft", target_value: null, target_unit: null, sort: 3, sampleTarget: "Modules 1–4 done" },
];

const m = (id: string, goal: number, name: string, cadence: Cadence, source: Source, sort: number, amount: number | null = null): MeasureRow => ({
  id: `00000000-0000-4000-8000-00000000b${id}`,
  goal_id: SAMPLE_GOALS[goal].id,
  name,
  cadence,
  source,
  amount,
  from_cycle: 1,
  to_cycle: null,
  sort,
});

export const SAMPLE_MEASURES: MeasureRow[] = [
  m("001", 0, "€ 800 invested on payday", "month", "invested_month", 0, 800),
  m("002", 1, "Train as planned in Hevy", "week", "hevy_plan", 0),
  m("003", 1, "Three runs", "week", "manual", 1),
  m("004", 1, "7.000 steps a day on average", "week", "steps", 2),
  m("005", 2, "One evening with friends", "week", "manual", 0),
  m("006", 3, "Two study sessions", "week", "manual", 0),
];

export const SAMPLE_CHECKS = (monday: string, month: string) =>
  new Set([`${SAMPLE_MEASURES[2].id}|${monday}`, `${SAMPLE_MEASURES[0].id}|${month}`, `${SAMPLE_MEASURES[2].id}|${addDays(monday, -7)}`]);

export const SAMPLE_JOURNAL = (today: string): JournalEntry[] =>
  [
    { d: 1, mood: 4, energy: 3, win: "Finished the report before lunch.", obstacle: "Stayed up too late scrolling.", note: "" },
    { d: 2, mood: 3, energy: 2, win: "Went to the gym despite feeling flat.", obstacle: "Ordered takeaway after a long day.", note: "Sleep was bad." },
    { d: 3, mood: 5, energy: 4, win: "Good dinner with friends.", obstacle: "", note: "" },
    { d: 5, mood: 2, energy: 2, win: "", obstacle: "Skipped training, stayed in bed.", note: "Low day." },
  ].map(({ d, ...e }) => ({ day: addDays(today, -d), ...e }));
