import { Bento, Card, row, rows } from "@/components/Card";
import { TrendingDown, TrendingUp, Minus } from "lucide-react";
import { eur } from "@/lib/format";
import { getTrends, type Verdict } from "@/modules/finance/trends";
import { MiniBars, SavedChart, WorthChart } from "@/modules/finance/TrendCharts";
import { BankBalanceForm } from "@/modules/finance/BankBalanceForm";
import { amsterdamYmd } from "@/modules/finance/facts";

export const dynamic = "force-dynamic";

const monthYear = (ym: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));
const monthOnly = (ym: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));
const shortDate = (ymd: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${eur(Math.abs(n))}`;

export default async function TrendsPage() {
  const v = await getTrends();

  if (!v.months.length) {
    return (
      <>
        <h1 className="text-3xl font-semibold tracking-tight">Trends</h1>
        <p className="mt-2 max-w-[62ch] text-muted">Upload your ING export on the Overview tab to see how your money moves over the months.</p>
      </>
    );
  }

  const first = v.months[0].month;
  const last = v.months.at(-1)!;
  const now = v.worth.at(-1);
  const start = v.worth[0];
  const nowTotal = now ? now.bank + now.investments : 0;
  const change = now && start ? nowTotal - (start.bank + start.investments) : 0;
  const latestIdx = v.latestComplete ? v.months.findIndex((m) => m.month === v.latestComplete) : -1;
  const hasVerdict = v.verdicts.length > 0;
  const hasCats = v.categories.length > 0 && !!v.latestComplete;
  const askBalance = v.missingBalance.length > 0;
  const phone = rows(
    row([hasVerdict && "verdict", 2]),
    row([askBalance && "balance", 2]),
    row([!!now && "worth", 2]),
    row(["saved", 2]),
    row([hasCats && "cats", 2]),
    row(["numbers", 2]),
  );
  const desktop = rows(
    row([hasVerdict && "verdict", 7], [askBalance && "balance", 5]),
    row([!!now && "worth", 12]),
    row(["saved", 12]),
    row([hasCats && "cats", 8], ["numbers", 4]),
  );

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Trends</h1>
      <p className="mt-2 max-w-[62ch] text-muted">
        {monthYear(first)} to {monthYear(last.month)}, from your ING and DEGIRO exports
        {v.dataUntil && <> (data up to {shortDate(v.dataUntil)})</>}.
      </p>
      {v.isSample && (
        <p className="mt-4 inline-block rounded-md border border-line px-2.5 py-1 text-xs text-muted">Showing sample data.</p>
      )}

      <div className="mt-8">
      <Bento phone={phone} desktop={desktop}>
      {hasVerdict && (
        <Card title="The verdict" area="verdict">
          <ul className="mt-2 divide-y divide-line">
            {v.verdicts.map((x, i) => (
              <VerdictLine key={i} v={x} />
            ))}
          </ul>
        </Card>
      )}

      {askBalance && (
        <Card title="Add your ING balance" area="balance">
          <BankBalanceForm accounts={v.missingBalance} today={amsterdamYmd(new Date())} />
        </Card>
      )}

      {now && (
        <Card size="hero" title={v.bankKnown ? "Net worth" : "Investments"} area="worth">
          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-4xl font-semibold tabular-nums tracking-tight">{eur(nowTotal)}</p>
            {v.worth.length > 1 && (
              <p className={`text-sm tabular-nums ${change >= 0 ? "text-gain" : "text-loss"}`}>
                {signed(change)} since {monthOnly(start.date.slice(0, 7))}
              </p>
            )}
          </div>
          <WorthChart points={v.worth} showBank={v.bankKnown} />
          {!v.bankKnown && (
            <p className="mt-3 max-w-[62ch] text-sm text-dawn">
              Your bank balance is missing: your ING exports don’t include the “balance after transaction” column, so
              this shows your investments only.
            </p>
          )}
          <p className="mt-3 max-w-[62ch] text-xs text-faint">
            Bank is your ING balance at each month end. DEGIRO only gives today’s value, so past months count your
            investments at the money you put in. Every new DEGIRO upload adds a real value.
            {!v.hasSavings && " Your ING savings account isn’t uploaded yet, so it’s not in here."}
          </p>
        </Card>
      )}

      <Card title="Saved each month" area="saved">
        <p className="mt-1 text-xs text-faint">
          What came in minus what you spent. Investing and transfers to savings don’t count as spending.
          {!last.complete && <> Striped: {monthOnly(last.month)} so far.</>}
        </p>
        <SavedChart months={v.months} target={v.target} />
      </Card>

      {hasCats && v.latestComplete && (
        <Card title="Where it goes" area="cats">
          <p className="mt-1 text-xs text-faint">
            {monthOnly(v.latestComplete)} against your usual (the average of the months before, up to six).
          </p>
          <ul className="mt-3 divide-y divide-line">
            {v.categories.slice(0, 10).map((c) => {
              const pct = c.average > 0 ? Math.round((c.diff / c.average) * 100) : null;
              const loud = Math.abs(c.diff) >= 50 && (pct === null || Math.abs(pct) >= 15);
              return (
                <li key={c.category} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_12rem]">
                  <p className="truncate text-[15px]">{c.category}</p>
                  <div className="hidden sm:block">
                    <MiniBars values={c.history} highlight={latestIdx} />
                  </div>
                  <p className="text-right tabular-nums">{eur(c.latest)}</p>
                  <p
                    className={`col-span-2 text-xs tabular-nums sm:col-span-1 sm:text-right sm:text-sm ${
                      loud ? (c.diff > 0 ? "text-loss" : "text-gain") : "text-faint"
                    }`}
                  >
                    {signed(c.diff)} vs {eur(c.average)}
                    {pct !== null && loud && ` (${pct > 0 ? "+" : ""}${pct}%)`}
                  </p>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card title="The numbers" area="numbers">
      <details className="mt-3">
        <summary className="cursor-pointer text-sm text-muted hover:text-text">Show every month as a table</summary>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[300px] text-sm tabular-nums">
            <thead className="text-left text-xs text-faint">
              <tr>
                <th className="py-2 font-normal">Month</th>
                <th className="py-2 text-right font-normal">Came in</th>
                <th className="py-2 text-right font-normal">Spent</th>
                <th className="py-2 text-right font-normal">Saved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {v.months.map((m) => (
                <tr key={m.month}>
                  <td className="py-2">
                    {monthYear(m.month)}
                    {!m.complete && <span className="text-faint"> (so far)</span>}
                  </td>
                  <td className="py-2 text-right text-muted">{eur(m.received)}</td>
                  <td className="py-2 text-right text-muted">{eur(m.spent)}</td>
                  <td className="py-2 text-right">{eur(m.saved)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      </Card>
      </Bento>
      </div>
    </>
  );
}

function VerdictLine({ v }: { v: Verdict }) {
  const Icon = v.tone === "good" ? TrendingUp : v.tone === "bad" ? TrendingDown : Minus;
  const color = v.tone === "good" ? "text-gain" : v.tone === "bad" ? "text-loss" : "text-faint";
  return (
    <li className="flex gap-3 py-3 text-[15px] leading-relaxed">
      <Icon className={`mt-1 size-4 shrink-0 ${color}`} aria-label={v.tone === "good" ? "Good" : v.tone === "bad" ? "Watch out" : "Note"} />
      <span>{v.text}</span>
    </li>
  );
}
