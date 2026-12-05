export type Area = "health" | "money" | "relationships" | "career";
export type Cadence = "week" | "month";
export type Source = "manual" | "hevy_plan" | "invested_month" | "calories" | "steps";

export const AREAS: Record<Area, string> = {
  money: "Money",
  health: "Health",
  relationships: "Relationships",
  career: "Career",
};

export interface MeasureView {
  id: string;
  name: string;
  cadence: Cadence;
  source: Source;
  /** Monday of this week, or the 1st of this month. */
  period: string;
  done: boolean;
  /** LifeOS filled it in (you can't untick it). */
  auto: boolean;
  /** You can tick it yourself. */
  tickable: boolean;
  detail: string | null;
}

export interface GoalView {
  id: string;
  area: Area;
  title: string;
  why: string;
  evidence: string;
  due: string;
  status: "draft" | "active" | "done" | "dropped";
  targetValue: number | null;
  targetUnit: "eur" | "kg" | null;
  cycleTarget: string | null;
  progress: { current: number; asOf: string | null; note: string | null } | null;
  /** Measures for the current cycle. */
  measures: MeasureView[];
}

export interface WeekScore {
  monday: string;
  /** 0–1, null when the week hasn't started or nothing applies. */
  score: number | null;
  current: boolean;
}

export type GoalActionResult = { ok: true } | { ok: false; error: string };

/** 85% of planned actions done = on track (12 Week Year rule). */
export const ON_TRACK = 0.85;

/** Journal: how many days back (including today) an entry can still be written. */
export const JOURNAL_DAYS = 3;

export interface JournalEntry {
  day: string;
  mood: number | null;
  energy: number | null;
  win: string;
  obstacle: string;
  note: string;
}
