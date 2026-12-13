import "server-only";
import { getDataSource, hasNotion, pageJsonBlock, plainText, queryDataSource } from "@/lib/notion";
import { sampleBriefing, sampleTasks } from "./sample";
import type { Briefing, TaskItem } from "./types";

export interface TodayData {
  briefing: Briefing | null;
  /** Before 16:30 the newest brief is yesterday's; its "tomorrow" part is about today. */
  fromYesterday: boolean;
  tasks: TaskItem[];
  isSample: boolean;
}

const amsterdamDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(d);

/**
 * The 16:30 cloud routine writes one page per day to the Notion "LifeOS
 * Briefings" database (with the Briefing JSON in a code block) and adds tasks
 * to the MyLife OS "Tasks" database. This reads both back.
 */
async function briefingFromNotion(date: string): Promise<Briefing | null> {
  const { results } = await queryDataSource(process.env.NOTION_BRIEFINGS_DS!, {
    filter: { property: "Date", date: { equals: date } },
    page_size: 1,
  });
  return results[0] ? pageJsonBlock<Briefing>(results[0].id) : null;
}

/** For the watchdog: did the routine write a brief for this Amsterdam date? */
export async function hasBriefing(date: string): Promise<boolean> {
  const { results } = await queryDataSource(process.env.NOTION_BRIEFINGS_DS!, {
    filter: { property: "Date", date: { equals: date } },
    page_size: 1,
  });
  return results.length > 0;
}

async function tasksFromNotion(): Promise<TaskItem[]> {
  const ds = process.env.NOTION_TASKS_DS!;
  // The "done" checkbox in this database has an empty name, so find it by type.
  const { properties } = await getDataSource(ds);
  const done = Object.values(properties).find((p) => p.type === "checkbox");

  const { results } = await queryDataSource(ds, {
    filter: done ? { property: done.id, checkbox: { equals: false } } : undefined,
    sorts: [{ property: "Due Date", direction: "ascending" }],
    page_size: 8,
  });
  return results.map((p) => ({
    id: p.id,
    title: plainText(p.properties["Task"]) || "Untitled",
    due: p.properties["Due Date"]?.date?.start?.slice(0, 10),
    done: false,
    fromEmail: Boolean(plainText(p.properties["Email ID"])),
    url: p.url,
  }));
}

export async function getTodayData(now = new Date()): Promise<TodayData> {
  if (!hasNotion()) {
    return { briefing: sampleBriefing(now), fromYesterday: false, tasks: sampleTasks(now), isSample: true };
  }
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [today, previous, tasks] = await Promise.all([
    briefingFromNotion(amsterdamDate(now)),
    briefingFromNotion(amsterdamDate(yesterday)),
    tasksFromNotion(),
  ]);
  // Until today's brief is written, yesterday's "tomorrow" part is today's brief.
  if (!today && previous?.tomorrowProse) {
    return { briefing: previous, fromYesterday: true, tasks, isSample: false };
  }
  return { briefing: today, fromYesterday: false, tasks, isSample: false };
}
