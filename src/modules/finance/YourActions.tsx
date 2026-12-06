import { WaitForReport } from "./CheckinParts";
import { ActionList } from "./ActionParts";
import type { ReportActions } from "./report-actions";

const dayLabel = (ymd: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`));

/** Inside the "Your actions" card on the Spending and Analyst reports. */
export function YourActions({ actions }: { actions: ReportActions }) {
  if (actions.running || !actions.items) return <WaitForReport text="Picking out what to do from this report…" />;
  return (
    <>
      <p className="mt-1 text-xs text-faint">One-off things this report asks of you. Add the ones you’ll do; they show up on Today.</p>
      <div className="mt-2">
        <ActionList
          actions={actions.items.map((a) => ({
            id: a.id,
            title: a.title,
            why: a.why,
            added: a.added,
            dueLabel: a.kind === "money" ? `Payday, ${dayLabel(a.due)}` : `Due ${dayLabel(a.due)}`,
          }))}
        />
      </div>
    </>
  );
}

export { dayLabel };

/** Example actions for the example reports (no database). Tapping "Add" there writes nothing. */
export function sampleActions(source: "coach" | "analyst"): ReportActions {
  const payday = () => {
    const d = new Date();
    if (d.getUTCDate() > 24) d.setUTCMonth(d.getUTCMonth() + 1, 24);
    else d.setUTCDate(24);
    return d.toISOString().slice(0, 10);
  };
  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const items =
    source === "coach"
      ? [
          { id: "sa1", title: "Cancel Disney+ before the next charge", why: "€ 9,99 a month you barely use.", kind: "other" as const, due: inDays(3), added: false },
          { id: "sa2", title: "Delete the Thuisbezorgd app for a month", why: "14 orders, € 212 in October.", kind: "other" as const, due: inDays(1), added: true },
        ]
      : [{ id: "sa3", title: "Buy € 74,30 of Vanguard FTSE All-World at DEGIRO", why: "Idle cash; the core is below 75%.", kind: "money" as const, due: payday(), added: false }];
  return { items, running: false };
}
