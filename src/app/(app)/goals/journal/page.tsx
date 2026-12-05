import { Bento, Card, row, rows } from "@/components/Card";
import { addDays } from "@/modules/habits/streak";
import { getJournal } from "@/modules/goals/data";
import { JournalForm } from "@/modules/goals/JournalForm";
import type { JournalEntry } from "@/modules/goals/types";

export const dynamic = "force-dynamic";

const longDay = (ymd: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
const oneDecimal = (n: number) => n.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default async function JournalPage() {
  const { today, open, history, isSample } = await getJournal();
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const byDay = new Map(history.map((e) => [e.day, e]));
  const week = history.filter((e) => e.day > addDays(today, -7));
  const avg = (k: "mood" | "energy") => {
    const v = week.map((e) => e[k]).filter((x): x is number => x !== null);
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
  };
  const written = last14.filter((d) => byDay.has(d)).length;

  const phone = rows(row(["entry", 2]), row(["pulse", 2]), row([history.length > 0 && "history", 2]));
  const desktop = rows(row(["entry", 7], ["pulse", 5]), row([history.length > 0 && "history", 12]));

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Journal</h1>
      <p className="mt-2 max-w-[62ch] text-muted">
        Two minutes in the evening. Your Sunday review reads the week back, so short and honest beats long.
      </p>
      {isSample && (
        <p className="mt-4 inline-block rounded-md border border-line px-2.5 py-1 text-xs text-muted">
          Showing example entries. Saving works once Supabase is connected.
        </p>
      )}

      <div className="mt-8">
        <Bento phone={phone} desktop={desktop}>
          <Card size="hero" title="Evening entry" area="entry">
            <JournalForm open={open} today={today} />
          </Card>

          <Card title="Last two weeks" area="pulse" meta={`${written} of 14 days written`}>
            <dl className="mt-4 flex gap-10">
              <Avg label="Mood, 7-day average" value={avg("mood")} />
              <Avg label="Energy, 7-day average" value={avg("energy")} />
            </dl>
            <div className="mt-6 space-y-2" aria-hidden="true">
              {(["mood", "energy"] as const).map((k) => (
                <div key={k} className="flex items-center gap-3">
                  <span className="w-14 text-xs text-faint">{k === "mood" ? "Mood" : "Energy"}</span>
                  <div className="grid h-8 flex-1 items-end gap-1" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
                    {last14.map((d) => {
                      const v = byDay.get(d)?.[k] ?? null;
                      return (
                        <span
                          key={d}
                          title={`${longDay(d)}: ${v ?? "no entry"}`}
                          className={`block rounded-sm ${v === null ? "h-1 bg-ink/60" : v >= 4 ? "bg-gain" : v === 3 ? "bg-muted/60" : "bg-loss/70"}`}
                          style={v === null ? undefined : { height: `${v * 6}px` }}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-faint">Green is 4–5, red is 1–2. Days without an entry stay flat.</p>
          </Card>

          {history.length > 0 && (
            <Card title="Earlier entries" area="history">
              <ul className="mt-3 divide-y divide-line">
                {history.slice(0, 30).map((e) => (
                  <Entry key={e.day} e={e} />
                ))}
              </ul>
            </Card>
          )}
        </Bento>
      </div>
    </>
  );
}

function Avg({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <dt className="text-xs text-faint">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">{value === null ? "–" : oneDecimal(value)}</dd>
    </div>
  );
}

function Entry({ e }: { e: JournalEntry }) {
  return (
    <li className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[9rem_1fr]">
      <div>
        <p className="text-[15px]">{longDay(e.day)}</p>
        <p className="text-xs tabular-nums text-faint">
          {[e.mood !== null && `mood ${e.mood}`, e.energy !== null && `energy ${e.energy}`].filter(Boolean).join(", ")}
        </p>
      </div>
      <div className="space-y-1 text-[15px]">
        {e.win && (
          <p>
            <span className="text-muted">Win: </span>
            {e.win}
          </p>
        )}
        {e.obstacle && (
          <p>
            <span className="text-muted">In the way: </span>
            {e.obstacle}
          </p>
        )}
        {e.note && <p className="text-muted">{e.note}</p>}
      </div>
    </li>
  );
}
