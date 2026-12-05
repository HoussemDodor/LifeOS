import { Bento, Card, row, rows } from "@/components/Card";
import { eur } from "@/lib/format";
import { getFinance, type AccountView, type HoldingView } from "@/modules/finance/data";
import { ImportExports, ReapplyRules } from "@/modules/finance/ImportExports";
import { TransactionList } from "@/modules/finance/TransactionList";

export const dynamic = "force-dynamic";

const cents = (n: number) => eur(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const shortDate = (ymd: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));
const daysSince = (ymd: string) => Math.floor((Date.now() - Date.parse(`${ymd.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
const monthName = (ym: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));

export default async function FinancePage() {
  const { accounts, holdings, transactions, month, isSample } = await getFinance();

  const bank = accounts.filter((a) => a.provider === "ing");
  const degiro = accounts.find((a) => a.provider === "degiro");
  const sum = (as: AccountView[]) => as.reduce((s, a) => s + (a.balance ?? 0), 0);
  const holdingsOf = (a?: AccountView) => (a ? holdings.filter((h) => h.accountId === a.id) : []);
  const invested = holdingsOf(degiro).reduce((s, h) => s + h.valueEur, 0);
  const bankTotal = sum(bank);
  const total = bankTotal + invested;
  const ingLatest = bank.map((a) => a.latestTxn).filter(Boolean).sort().at(-1) ?? null;
  const hasAnything = accounts.length > 0;

  const holdingRows = holdingsOf(degiro);
  const phone = rows(
    row(["ing", 1], ["degiro", 1]),
    row([hasAnything && "worth", 2]),
    row([!!month && "month", 2]),
    row([bank.length > 0 && "accounts", 2]),
    row([holdingRows.length > 0 && "holdings", 2]),
    row([transactions.length > 0 && "txns", 2]),
    row(["import", 2]),
  );
  const desktop = hasAnything
    ? rows(
        row(["worth", 8], ["ing", 4]),
        row(["worth", 8], ["degiro", 4]),
        row([!!month && "month", 7], [bank.length > 0 && "accounts", 5]),
        row([holdingRows.length > 0 && "holdings", 7], ["import", 5]),
        row([transactions.length > 0 && "txns", 12]),
      )
    : rows(row(["ing", 6], ["degiro", 6]), row(["import", 12]));

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Finance</h1>
      <p className="mt-2 max-w-[62ch] text-muted">
        Everything you own, from your monthly ING and DEGIRO exports. LifeOS only reads: it can never move money or trade.
      </p>
      {isSample && (
        <p className="mt-4 inline-block rounded-md border border-line px-2.5 py-1 text-xs text-muted">
          Showing sample data. Connect Supabase to import your own.
        </p>
      )}

      <div className="mt-8">
        <Bento phone={phone} desktop={desktop}>
          <Source
            area="ing"
            name="ING"
            status={ingLatest ? `Up to ${shortDate(ingLatest)}` : "No export yet"}
            stale={!ingLatest || daysSince(ingLatest) > 35}
          />
          <Source
            area="degiro"
            name="DEGIRO"
            status={degiro?.balanceAsOf ? `Portfolio of ${shortDate(degiro.balanceAsOf)}` : "No export yet"}
            stale={!degiro?.balanceAsOf || daysSince(degiro.balanceAsOf) > 35}
          />

          {hasAnything && (
            <Card size="hero" title="Net worth" area="worth" href="/finance/trends" hrefLabel="Trends">
              <p className="mt-4 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">{eur(total)}</p>
              <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
                <Part label="Bank" value={bankTotal} />
                {degiro && <Part label="Investments" value={invested} />}
              </dl>
            </Card>
          )}

          {month && (
            <Card title={monthName(month.month)} area="month">
              <dl className="mt-3 flex gap-10">
                <div>
                  <dt className="text-xs text-faint">Spent (your share)</dt>
                  <dd className="text-2xl font-semibold tabular-nums tracking-tight">{eur(month.spent)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-faint">Came in</dt>
                  <dd className="text-2xl font-semibold tabular-nums tracking-tight text-gain">{eur(month.received)}</dd>
                </div>
              </dl>
              {month.byCategory.length > 0 && (
                <ul className="mt-5 divide-y divide-line border-t border-line">
                  {month.byCategory.slice(0, 7).map((c) => (
                    <li key={c.category} className="flex justify-between gap-4 py-2.5 text-[15px]">
                      <span>{c.category}</span>
                      <span className="tabular-nums text-muted">{eur(c.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-faint">
                Transfers between your own accounts, investing and Tikkie paybacks don’t count as spending or income.
              </p>
            </Card>
          )}

          {bank.length > 0 && (
            <Card title="Bank accounts" area="accounts">
              <ul className="mt-3 divide-y divide-line">
                {bank.map((a) => (
                  <li key={a.id} className="flex items-baseline justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[15px]">{a.name}</p>
                      <p className="text-xs text-faint">
                        {a.kind === "savings" ? "Savings" : "Current account"}
                        {a.balanceAsOf && ` · balance on ${shortDate(a.balanceAsOf)}`}
                      </p>
                    </div>
                    <p className="shrink-0 tabular-nums">{a.balance === null ? "—" : cents(a.balance)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {holdingRows.length > 0 && (
            <Card title="Investments" meta="share of all investments" area="holdings" href="/finance/portfolio" hrefLabel="Portfolio">
              <Holdings title="DEGIRO" rows={holdingRows} total={invested} />
            </Card>
          )}

          {transactions.length > 0 && (
            <Card title="Recent transactions" area="txns" meta={<span>Tap one to fix its category or a Tikkie match · <ReapplyRules /></span>}>
              <TransactionList transactions={transactions} showAccount={bank.length > 1} />
            </Card>
          )}

          <Card title={hasAnything ? "Upload this month’s exports" : "Upload your exports"} area="import">
            <div className="mt-4">
              <ImportExports first={!hasAnything} />
            </div>
          </Card>
        </Bento>
      </div>
    </>
  );
}

function Source({ area, name, status, stale }: { area: string; name: string; status: string; stale: boolean }) {
  return (
    <Card size="tile" area={area}>
      <p className="text-[15px]">{name}</p>
      <p className={`mt-0.5 text-xs ${stale ? "text-dawn" : "text-faint"}`}>{status}</p>
    </Card>
  );
}

function Part({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex gap-2">
      <dt className="text-faint">{label}</dt>
      <dd className="tabular-nums text-muted">{eur(value)}</dd>
    </div>
  );
}

function Holdings({ title, rows, total }: { title: string; rows: HoldingView[]; total: number }) {
  if (!rows.length) return null;
  return (
    <div className="mt-4">
      <h3 className="text-xs text-faint">{title}</h3>
      <ul className="mt-1 divide-y divide-line">
        {rows.map((h) => (
          <li key={h.symbol} className="flex items-baseline justify-between gap-4 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[15px]">{h.name}</p>
              <p className="truncate text-xs text-faint">
                {h.symbol === "CASH" ? "Cash" : `${h.symbol} · ${h.quantity.toLocaleString("nl-NL", { maximumFractionDigits: 8 })}`}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="tabular-nums">{eur(h.valueEur)}</p>
              <p className="text-xs tabular-nums text-faint">
                {total > 0 ? `${((h.valueEur / total) * 100).toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%` : ""}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
