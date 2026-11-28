export interface AgendaEvent {
  id: string;
  title: string;
  start: string; // ISO
  end: string; // ISO
  location?: string;
  /** Emails the brief routine linked to this meeting. */
  relatedEmailIds?: string[];
}

export interface BriefEmail {
  id: string;
  from: string;
  subject: string;
  summary: string;
  needsAction: boolean;
  webLink?: string;
}

export interface Briefing {
  date: string; // YYYY-MM-DD
  generatedAt: string; // ISO
  /** "Left for today": a few sentences in plain English, written by the 16:30 routine. */
  prose: string;
  /** "Tomorrow": what's on the next day. Missing on briefs from before 2026-11-29. */
  tomorrowProse?: string;
  /** All of the brief's own day (the ribbon draws the whole day). */
  events: AgendaEvent[];
  /** The next day's events. */
  tomorrowEvents?: AgendaEvent[];
  emails: BriefEmail[];
  /** Newsletters/notifications counted but not turned into tasks. */
  skippedCount: number;
}

export interface TaskItem {
  id: string;
  title: string;
  due?: string; // YYYY-MM-DD
  done: boolean;
  fromEmail: boolean;
  url?: string;
}

export interface NetWorthGlance {
  total: number;
  change30d: number;
  currency: "EUR";
  history: number[]; // last 30 daily totals
}
