import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { recordUsage } from "@/lib/ai-usage";
import { db } from "@/lib/supabase";
import { COACH_MODEL } from "./coach";
import { amsterdamYmd } from "./facts";

/**
 * After a spending or portfolio report, a small extra step picks out 0–3
 * one-off things to actually do ("buy € 74 of the all-world fund", "cancel the
 * spare STRATO domains"). They only become Notion tasks when Houssem taps
 * "Add to my tasks"; nothing is added on its own. Monthly rules (the coach's
 * promises, "keep the split at 75/25") are left out: those aren't tasks.
 */

/** Salary lands on the 24th, so money actions go on the next one. */
export const PAYDAY = 24;

export type ActionSource = "coach" | "analyst";

const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** The next payday on or after `today` (YYYY-MM-DD). */
export function nextPayday(today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (d <= PAYDAY) return `${y}-${pad(m)}-${PAYDAY}`;
  return m === 12 ? `${y + 1}-01-${PAYDAY}` : `${y}-${pad(m + 1)}-${PAYDAY}`;
}

const Extracted = z.object({
  actions: z
    .array(z.object({ title: z.string().min(1).max(200), why: z.string(), kind: z.enum(["money", "other"]), due: z.string() }))
    .transform((a) => a.slice(0, 3)),
});

const SCHEMA = {
  type: "object",
  properties: {
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "The task as it will appear in his task list, max ~70 characters" },
          why: { type: "string", description: "One short sentence from the report on why" },
          kind: { type: "string", enum: ["money", "other"] },
          due: { type: "string", description: "YYYY-MM-DD" },
        },
        required: ["title", "why", "kind", "due"],
        additionalProperties: false,
      },
    },
  },
  required: ["actions"],
  additionalProperties: false,
};

const SYSTEM = `You turn one of Houssem's monthly finance reports (from LifeOS, his personal dashboard) into a short to-do list.

Pick 0 to 3 one-off actions the report asks him to take: things he does once and can tick off. Good examples: "Buy € 74 of Vanguard FTSE All-World at DEGIRO", "Cancel unused STRATO domains", "Check whether the Spotify plan is still shared".

Leave out:
- monthly rules and habits ("max 7 takeaway orders a month", "keep the core at 75%", "don't add to the satellite"); those are tracked elsewhere.
- things to watch or wait for (earnings dates, prices), unless the report asks him to do something concrete on that date.
- anything the report doesn't clearly ask for. Fewer is better; an empty list is fine.
- moving money to savings: that task is made separately from his savings target.

For each action:
- title: imperative, specific, with the real amount, shop or fund from the report. Money the Dutch way (€ 1.234,56). Max ~70 characters.
- why: one short sentence, using the report's own numbers.
- kind: "money" when the action is buying an investment or moving money (it is then planned on his payday); "other" for everything else (cancelling, checking, calling, changing a plan).
- due: for "other", a realistic date within 7 days of today; for "money", any date (LifeOS sets it to his payday).

LifeOS never trades or moves money; these are reminders for him. Use only what the report says.`;

/** Pick the actions out of one finished report and save them. Never throws. */
export async function extractActions(checkinId: string, source: ActionSource, report: unknown): Promise<void> {
  // Claim the run, so two page loads (or a page load and the report itself) don't both pay for it.
  const { data: claimed } = await db()
    .from("finance_checkins")
    .update({ actions_status: "running", actions_started_at: new Date().toISOString() })
    .eq("id", checkinId)
    .or(`actions_status.is.null,and(actions_status.eq.running,actions_started_at.lt.${new Date(Date.now() - 5 * 60_000).toISOString()})`)
    .select("id");
  if (!claimed?.length) return;

  try {
    const today = amsterdamYmd(new Date());
    const payday = nextPayday(today);
    const client = new Anthropic();
    const msg = await client.beta.messages.create({
      model: COACH_MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: `Today is ${today}; his next payday is ${payday}.\nThis is the ${source === "coach" ? "spending coach's" : "portfolio analyst's"} report, as JSON:\n\n${JSON.stringify(trim(source, report))}`,
        },
      ],
    });
    await recordUsage("report_actions", msg.model, msg.usage, checkinId);
    if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens") throw new Error(`stopped: ${msg.stop_reason}`);
    const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const { actions } = Extracted.parse(JSON.parse(text));

    const weekOut = addDays(today, 7);
    const rows = actions.map((a) => {
      const asked = /^\d{4}-\d{2}-\d{2}$/.test(a.due) ? a.due : addDays(today, 3);
      const due = a.kind === "money" ? payday : asked < today ? today : asked > weekOut ? weekOut : asked;
      return { source, checkin_id: checkinId, title: a.title.trim(), why: a.why.trim() || null, kind: a.kind, due };
    });
    if (rows.length) {
      const { error } = await db().from("finance_actions").insert(rows);
      if (error) throw new Error(error.message);
    }
    await db().from("finance_checkins").update({ actions_status: "done" }).eq("id", checkinId);
  } catch (err) {
    console.error("extractActions:", err);
    await db().from("finance_checkins").update({ actions_status: "failed" }).eq("id", checkinId);
  }
}

/** Only the parts of a report that can hold an action (no research, no sources). */
function trim(source: ActionSource, report: unknown) {
  const r = report as Record<string, unknown>;
  if (source === "coach") {
    return { headline: r.headline, briefing: r.briefing, savings_ideas: r.savings_ideas };
  }
  const core = r.core as { plan?: unknown } | undefined;
  return { headline: r.headline, briefing: r.briefing, new_money: r.new_money, positions: r.positions, core_plan: core?.plan, watch: r.watch };
}

/* ---------- Reading them for the report pages ---------- */

export interface ActionView {
  id: string;
  title: string;
  why: string | null;
  kind: "money" | "other";
  due: string;
  added: boolean;
}

export interface ReportActions {
  /** null: not looked for yet (or still running); [] means the report had none. */
  items: ActionView[] | null;
  running: boolean;
}

/** The actions of one report. Starts the extraction in the background for this month's report if it never ran. */
export async function getReportActions(
  checkinId: string,
  opts: { month: string; currentMonth: string },
): Promise<ReportActions & { needsRun: boolean }> {
  const [{ data: c }, { data: rows }] = await Promise.all([
    db().from("finance_checkins").select("actions_status,actions_started_at").eq("id", checkinId).single(),
    db()
      .from("finance_actions")
      .select("id,title,why,kind,due,notion_page_id")
      .eq("checkin_id", checkinId)
      .order("due")
      .order("created_at"),
  ]);
  const status = c?.actions_status ?? null;
  const stale = status === "running" && c?.actions_started_at && Date.now() - Date.parse(c.actions_started_at) > 5 * 60_000;
  const running = status === "running" && !stale;
  const items =
    status === "done" ? (rows ?? []).map((r) => ({ id: r.id, title: r.title, why: r.why, kind: r.kind, due: r.due, added: Boolean(r.notion_page_id) })) : null;
  return { items, running, needsRun: opts.month === opts.currentMonth && (status === null || Boolean(stale)) };
}

/** This payday's savings task for the active target, if it was added already. */
export async function savingsTaskAdded(targetId: string): Promise<{ due: string; added: boolean }> {
  const due = nextPayday(amsterdamYmd(new Date()));
  const { data } = await db().from("finance_actions").select("notion_page_id").eq("target_id", targetId).eq("due", due).maybeSingle();
  return { due, added: Boolean(data?.notion_page_id) };
}
