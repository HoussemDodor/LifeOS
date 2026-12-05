import "server-only";
import { db, hasDatabase } from "@/lib/supabase";
import { NEITHER, addMonths, amsterdamYmd, loadRows } from "./facts";

/**
 * Trends over time (requirement F4), computed by LifeOS, no AI.
 *
 * - Spent / came in / saved per month use the same rules as the check-in:
 *   your share after Tikkie paybacks, refunds lower spending, transfers,
 *   investing and paybacks are neither.
 * - Bank balance at each month end is worked back from each ING account's
 *   latest balance minus the transactions after that date.
 * - Investments in past months count at money put in (DEGIRO buys minus
 *   sells). Real values appear where a snapshot exists: every DEGIRO
 *   portfolio upload saves one in `net_worth_daily`.
 */

export interface TrendMonth {
  month: string; // YYYY-MM
  spent: number;
  received: number;
  saved: number;
  /** false for a month the export doesn't fully cover yet. */
  complete: boolean;
  byCategory: Record<string, number>;
}

export interface WorthPoint {
  date: string; // YYYY-MM-DD
  bank: number;
  investments: number;
  /** "put-in": investments at money put in; "real": a real portfolio value. */
  basis: "put-in" | "real";
}

export interface CategoryTrend {
  category: string;
  latest: number; // last complete month
  average: number; // the complete months before it, up to 6
  diff: number;
  history: number[]; // every month, oldest first
}

export interface Verdict {
  tone: "good" | "bad" | "neutral";
  text: string;
}

export interface TrendsView {
  months: TrendMonth[];
  worth: WorthPoint[];
  categories: CategoryTrend[];
  target: number | null;
  dataUntil: string | null;
  latestComplete: string | null;
  verdicts: Verdict[];
  /** An ING savings account has been uploaded. */
  hasSavings: boolean;
  /** At least one ING account has a known balance; without it the bank part is left out. */
  bankKnown: boolean;
  /** ING accounts with no balance yet, for the form that adds one. */
  missingBalance: { id: string; name: string }[];
  isSample: boolean;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const monthEnd = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

export async function getTrends(now = new Date()): Promise<TrendsView> {
  if (!hasDatabase()) return sample(now);

  const [{ data: accounts }, { data: trades }, { data: targets }, { data: snaps }] = await Promise.all([
    db().from("finance_accounts").select("id,provider,kind,name,balance,balance_as_of"),
    db().from("portfolio_trades").select("traded_at,total_eur"),
    db().from("finance_targets").select("monthly_savings").eq("status", "active").order("created_at", { ascending: false }).limit(1),
    db().from("net_worth_daily").select("date,investments").not("investments", "is", null).order("date"),
  ]);

  const { data: first } = await db().from("transactions").select("booked_at").order("booked_at").limit(1);
  const firstDate: string | undefined = first?.[0]?.booked_at;
  const empty: TrendsView = {
    months: [], worth: [], categories: [], target: null, dataUntil: null, latestComplete: null, verdicts: [], hasSavings: false, bankKnown: false, missingBalance: [], isSample: false,
  };
  if (!firstDate) return empty;

  const today = amsterdamYmd(now);
  const rows = await loadRows(firstDate, today);
  const accountOf = new Map<string, string>();
  {
    // loadRows doesn't carry the account; the bank walk-back needs it.
    for (let page = 0; ; page++) {
      const { data } = await db().from("transactions").select("id,account_id").order("id").range(page * 1000, page * 1000 + 999);
      for (const r of data ?? []) accountOf.set(r.id, r.account_id);
      if (!data || data.length < 1000) break;
    }
  }
  const dataUntil = rows.at(-1)?.date ?? null;

  // Per-month totals, same rules as the check-in.
  const paidBack = new Map<string, number>();
  for (const r of rows) if (r.offsetsId && r.amount > 0) paidBack.set(r.offsetsId, (paidBack.get(r.offsetsId) ?? 0) + r.amount);
  const firstMonth = firstDate.slice(0, 7);
  const lastMonth = (dataUntil ?? firstDate).slice(0, 7);
  const monthIds: string[] = [];
  for (let m = firstMonth; m <= lastMonth; m = addMonths(m, 1)) monthIds.push(m);

  const months: TrendMonth[] = monthIds.map((m) => {
    const by: Record<string, number> = {};
    let spent = 0;
    let received = 0;
    for (const r of rows) {
      if (!r.date.startsWith(m) || NEITHER.has(r.category)) continue;
      if (r.amount < 0) {
        const share = Math.max(0, -r.amount - (paidBack.get(r.id) ?? 0));
        spent += share;
        by[r.category] = (by[r.category] ?? 0) + share;
      } else if (r.category === "Income") received += r.amount;
      else {
        spent -= r.amount;
        by[r.category] = (by[r.category] ?? 0) - r.amount;
      }
    }
    for (const k of Object.keys(by)) by[k] = r2(by[k]);
    // Complete when the export reaches the month's last day, or a later month has data.
    const complete = !!dataUntil && (dataUntil >= monthEnd(m) || dataUntil.slice(0, 7) > m);
    return { month: m, spent: r2(spent), received: r2(received), saved: r2(received - spent), complete, byCategory: by };
  });

  // Net worth at each month end (or at the last data date for the newest month).
  const bankAccounts = (accounts ?? []).filter((a) => a.provider === "ing" && a.balance !== null);
  // The known balance is the end-of-day balance on balance_as_of. Earlier days: take
  // off what happened after; later days: add what happened since.
  const bankAt = (date: string) =>
    bankAccounts.reduce((sum, a) => {
      const asOf: string = a.balance_as_of ?? dataUntil ?? date;
      const [lo, hi, sign] = date < asOf ? [date, asOf, -1] : [asOf, date, 1];
      const moved = rows
        .filter((r) => r.date > lo && r.date <= hi && accountOf.get(r.id) === a.id)
        .reduce((s, r) => s + r.amount, 0);
      return sum + Number(a.balance) + sign * moved;
    }, 0);
  const putInAt = (date: string) => (trades ?? []).filter((t) => t.traded_at <= date).reduce((s, t) => s - Number(t.total_eur ?? 0), 0);

  const worth: WorthPoint[] = months.map((m) => {
    const date = m.complete ? monthEnd(m.month) : dataUntil!;
    return { date, bank: r2(bankAt(date)), investments: r2(putInAt(date)), basis: "put-in" };
  });
  // Real portfolio values: snapshots, and the current DEGIRO balance.
  const degiro = (accounts ?? []).find((a) => a.provider === "degiro" && a.balance !== null);
  const real = new Map<string, number>();
  for (const s of snaps ?? []) real.set(s.date, Number(s.investments));
  if (degiro?.balance_as_of && !real.has(degiro.balance_as_of)) real.set(degiro.balance_as_of, Number(degiro.balance));
  for (const [date, investments] of real) {
    const point: WorthPoint = { date, bank: r2(bankAt(date)), investments: r2(investments), basis: "real" };
    const same = worth.findIndex((w) => w.date === date);
    if (same >= 0) worth[same] = point;
    else worth.push(point);
  }
  worth.sort((a, b) => a.date.localeCompare(b.date));
  // Points before the first ING data have no bank balance: leave them out.
  const worthShown = worth.filter((w) => w.date >= firstDate);

  // Categories: last complete month vs the complete months before it (up to 6).
  const completeMonths = months.filter((m) => m.complete);
  const latest = completeMonths.at(-1);
  const before = completeMonths.slice(0, -1).slice(-6);
  const allCats = new Set(months.flatMap((m) => Object.keys(m.byCategory)));
  const categories: CategoryTrend[] = latest
    ? [...allCats]
        .map((c) => {
          const avg = before.length ? before.reduce((s, m) => s + Math.max(0, m.byCategory[c] ?? 0), 0) / before.length : 0;
          const now = Math.max(0, latest.byCategory[c] ?? 0);
          return {
            category: c,
            latest: r2(now),
            average: r2(avg),
            diff: r2(now - avg),
            history: months.map((m) => Math.max(0, m.byCategory[c] ?? 0)),
          };
        })
        .filter((c) => c.latest > 0 || c.average > 0)
        .sort((a, b) => Math.max(b.latest, b.average) - Math.max(a.latest, a.average))
    : [];

  const target = targets?.[0] ? Number(targets[0].monthly_savings) : null;
  const view: TrendsView = {
    months,
    worth: worthShown,
    categories,
    target,
    dataUntil,
    latestComplete: latest?.month ?? null,
    verdicts: [],
    hasSavings: (accounts ?? []).some((a) => a.kind === "savings"),
    bankKnown: bankAccounts.length > 0,
    missingBalance: (accounts ?? []).filter((a) => a.provider === "ing" && a.balance === null).map((a) => ({ id: a.id, name: a.name })),
    isSample: false,
  };
  view.verdicts = verdicts(view);
  return view;
}

const eurText = (n: number) =>
  new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
const monthLong = (ym: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));
const avgOf = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/** Short, opinionated lines from fixed rules. Most important first, at most four. */
export function verdicts(v: Pick<TrendsView, "months" | "worth" | "categories" | "target" | "latestComplete" | "bankKnown">): Verdict[] {
  const out: Verdict[] = [];
  const done = v.months.filter((m) => m.complete);
  if (!done.length) return out;

  // 1. Savings vs target.
  const avgSaved = avgOf(done.map((m) => m.saved));
  if (v.target) {
    const hits = done.filter((m) => m.saved >= v.target!).length;
    const gap = v.target - avgSaved;
    out.push(
      gap <= 0
        ? { tone: "good", text: `You hit your ${eurText(v.target)} target in ${hits} of ${done.length} months and average ${eurText(avgSaved)}. The target is too easy: raise it.` }
        : hits === 0
          ? { tone: "bad", text: `You haven't hit your ${eurText(v.target)} target in any of the last ${done.length} months. You average ${eurText(avgSaved)}, ${eurText(gap)} short every month.` }
          : { tone: gap > v.target * 0.25 ? "bad" : "neutral", text: `You hit your ${eurText(v.target)} target in ${hits} of ${done.length} months. On average you save ${eurText(avgSaved)}, ${eurText(gap)} a month short.` },
    );
  } else {
    out.push({ tone: avgSaved > 0 ? "neutral" : "bad", text: `You save ${eurText(avgSaved)} a month on average. Set a target in a check-in to measure it.` });
  }

  // 2. Direction: last 3 complete months vs the 3 before.
  if (done.length >= 6) {
    const recent = avgOf(done.slice(-3).map((m) => m.saved));
    const prior = avgOf(done.slice(-6, -3).map((m) => m.saved));
    const d = recent - prior;
    if (Math.abs(d) >= 100)
      out.push(
        d > 0
          ? { tone: "good", text: `It's getting better: the last three months you saved ${eurText(recent)} a month, ${eurText(d)} more than the three before.` }
          : { tone: "bad", text: `It's slipping: the last three months you saved ${eurText(recent)} a month, ${eurText(-d)} less than the three before.` },
      );
  }

  // 3. Biggest riser and faller in the last complete month.
  if (v.latestComplete) {
    const name = monthLong(v.latestComplete);
    const risers = v.categories.filter((c) => c.average > 0 && c.diff >= 50 && c.diff / c.average >= 0.25).sort((a, b) => b.diff - a.diff);
    const fallers = v.categories.filter((c) => c.average >= 50 && c.diff <= -50).sort((a, b) => a.diff - b.diff);
    const up = risers[0];
    if (up)
      out.push({
        tone: "bad",
        text: `${up.category} went up: ${eurText(up.latest)} in ${name}, ${Math.round((up.diff / up.average) * 100)}% above your usual ${eurText(up.average)}. At that pace it costs ${eurText(up.diff * 12)} a year extra.`,
      });
    const down = fallers[0];
    if (down)
      out.push({
        tone: "good",
        text: `${down.category} came down to ${eurText(down.latest)} in ${name}, ${eurText(-down.diff)} below your usual. Keep it there.`,
      });
  }

  // 4. Net worth since the first point.
  if (v.bankKnown && v.worth.length >= 2 && out.length < 4) {
    const a = v.worth[0];
    const b = v.worth.at(-1)!;
    const d = b.bank + b.investments - (a.bank + a.investments);
    out.push({
      tone: d >= 0 ? "good" : "bad",
      text: `Net worth is ${d >= 0 ? "up" : "down"} ${eurText(Math.abs(d))} since ${monthLong(a.date.slice(0, 7))}.`,
    });
  }
  return out.slice(0, 4);
}

function sample(now: Date): TrendsView {
  const end = amsterdamYmd(now).slice(0, 7);
  const ids = Array.from({ length: 10 }, (_, i) => addMonths(end, i - 10));
  const months: TrendMonth[] = ids.map((m, i) => {
    const eating = 180 + ((i * 37) % 160);
    const groceries = 300 + ((i * 23) % 60);
    const spent = 1150 + eating + groceries + ((i * 91) % 300);
    return {
      month: m,
      spent,
      received: 3100,
      saved: 3100 - spent,
      complete: i < 9,
      byCategory: { Housing: 1150, "Eating out": eating, Groceries: groceries },
    };
  });
  let bank = 6000;
  const worth: WorthPoint[] = months.map((m, i) => {
    bank += m.saved - 1000;
    return { date: monthEnd(m.month), bank, investments: 9000 + i * 1000, basis: i === months.length - 1 ? "real" : "put-in" };
  });
  const done = months.filter((m) => m.complete);
  const latest = done.at(-1)!;
  const before = done.slice(0, -1).slice(-6);
  const categories = Object.keys(latest.byCategory).map((c) => {
    const average = avgOf(before.map((m) => m.byCategory[c] ?? 0));
    return { category: c, latest: latest.byCategory[c], average, diff: latest.byCategory[c] - average, history: months.map((m) => m.byCategory[c] ?? 0) };
  });
  const view: TrendsView = { months, worth, categories, target: 1500, dataUntil: amsterdamYmd(now), latestComplete: latest.month, verdicts: [], hasSavings: true, bankKnown: true, missingBalance: [{ id: "sample", name: "ING current ··4567" }], isSample: true };
  view.verdicts = verdicts(view);
  return view;
}
