import Link from "next/link";
import { after } from "next/server";
import { ExternalLink } from "lucide-react";
import { Bento, Card, row, rows } from "@/components/Card";
import { Markdown } from "@/components/Markdown";
import { eur } from "@/lib/format";
import { hasDatabase } from "@/lib/supabase";
import { CorePlanDecision, RunAnalysis } from "@/modules/finance/AnalystParts";
import { WaitForReport } from "@/modules/finance/CheckinParts";
import type { AnalystReport } from "@/modules/finance/analyst";
import { getAnalystPage, type CorePlan } from "@/modules/finance/analyst-data";
import { hasAnthropic } from "@/modules/finance/coach";
import { monthToReview } from "@/modules/finance/facts";
import { extractActions, getReportActions } from "@/modules/finance/report-actions";
import { sampleActions, YourActions } from "@/modules/finance/YourActions";

export const dynamic = "force-dynamic";
// The analyst runs in the background after the button is pressed; give it room.
export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const monthName = (ym: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));
const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Amsterdam" }).format(
    new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso),
  );
const pct = (n: number) => `${n.toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%`;
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${eur(Math.abs(n))}`;
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
const VERDICT = { hold: "Hold", add: "Add", trim: "Trim" } as const;

type Stock = AnalystReport["research"]["stocks"][number];
type Fund = AnalystReport["research"]["funds"][number];

export default async function AnalystPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const { current, history, plans, isSample } = await getAnalystPage(id && UUID.test(id) ? id : undefined);
  const r = current?.status === "done" ? current.report : null;
  const f = current?.facts;
  const proposal = plans.find((p) => p.status === "proposed");
  const active = plans.find((p) => p.status === "active");
  const ready = hasDatabase() && hasAnthropic();

  // One-off actions from this report (picked out once, in the background, if that never ran).
  const actions = r && current && hasDatabase() && !isSample ? await getReportActions(current.id, { month: current.month, currentMonth: monthToReview() }) : null;
  const runNow = Boolean(actions?.needsRun && hasAnthropic());
  if (runNow && current && r) after(() => extractActions(current.id, "analyst", r));
  const actionsView = isSample && r ? sampleActions("analyst") : actions && { items: runNow ? null : actions.items, running: actions.running || runNow };
  const showActions = Boolean(actionsView && (actionsView.running || (actionsView.items?.length ?? 0) > 0));
  const side = r ? ([(proposal || active) && "coreplan", "money", r.watch.length > 0 && "watch"].filter(Boolean) as string[]) : [];
  const status = current?.status === "running" || current?.status === "failed" || (!current && !isSample && hasDatabase());
  const phone = rows(
    row(["run", 2]),
    row([status && "status", 2]),
    row([!!(r && f) && "head", 2]),
    row([showActions && "actions", 2]),
    row([!!r && "brief", 2]),
    ...side.map((x) => row([x, 2])),
    row([!!(r && f) && "satellite", 2]),
    row([!!r && "core", 2]),
    row([history.length > 1 && "history", 2]),
  );
  const desktop = rows(
    row(["run", 12]),
    row([status && "status", 12]),
    row([!!(r && f) && "head", 12]),
    row([showActions && "actions", 12]),
    ...side.map((x) => row(["brief", 8], [x, 4])),
    row([!!(r && f) && "satellite", 12]),
    row([!!r && "core", 12]),
    row([history.length > 1 && "history", 12]),
  );

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Portfolio analyst</h1>
      <p className="mt-2 max-w-[62ch] text-muted">
        A monthly review of your investments against your own rules, with a source for every claim. It runs with the
        check-in, or on its own from here.
      </p>
      {isSample && (
        <p className="mt-4 inline-block rounded-md border border-line px-2.5 py-1 text-xs text-muted">
          Showing an example report. Yours appears after your first analysis.
        </p>
      )}

      <div className="mt-8">
        <Bento phone={phone} desktop={desktop}>
          <Card area="run">
            <RunAnalysis
              disabled={!ready || current?.status === "running"}
              label={history.some((h) => h.status === "done") ? "Run the analysis again" : "Run the analysis"}
            />
          </Card>

          {status && (
            <Card area="status">
              {current?.status === "running" && <WaitForReport text="The analyst is researching your holdings…" />}
              {current?.status === "failed" && (
                <p role="status" className="text-loss">
                  The analysis didn’t finish: {current.error ?? "unknown error"}
                </p>
              )}
              {!current && <p className="text-muted">No analysis yet. Press the button, or run the monthly check-in.</p>}
            </Card>
          )}

          {r && f && (
            <Card
              size="hero"
              area="head"
              title={monthName(current!.month)}
              meta={[
                current!.finishedAt && `written ${day(current!.finishedAt)}`,
                f.degiro_export_date && `DEGIRO data of ${day(f.degiro_export_date)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              <p className="mt-3 max-w-[30ch] text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{r.headline}</p>
              <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3">
                <Stat label="Worth" value={eur(f.totals.worth_eur)} />
                {f.totals.gain_eur !== null && (
                  <Stat
                    label="Gain on what you put in"
                    value={`${signed(f.totals.gain_eur)} (${pct(f.totals.gain_pct ?? 0)})`}
                    tone={f.totals.gain_eur >= 0 ? "gain" : "loss"}
                  />
                )}
                <Stat label="Core / satellite" value={`${pct(f.split_pct.core)} / ${pct(f.split_pct.satellite)}`} />
              </dl>
              {r.failed.length > 0 && (
                <p className="mt-3 text-sm text-dawn">Research didn’t finish for {r.failed.join(", ")}; the report covers the rest.</p>
              )}
            </Card>
          )}

          {showActions && actionsView && (
            <Card title="Your actions" area="actions">
              <YourActions actions={actionsView} />
            </Card>
          )}

          {r && (
            <Card title="The analyst" area="brief" href="/finance/analyst/chat" hrefLabel="Ask the analyst">
              <Markdown text={r.briefing} className="mt-4 max-w-[62ch] font-serif text-[1.15rem] leading-[1.65] text-text/90" />
            </Card>
          )}

          {r && (
            <Card title="Where new money goes" area="money">
              <p className="mt-3 border-l-2 border-dawn pl-3 text-[15px]">{r.new_money}</p>
            </Card>
          )}

          {r && (proposal || active) && (
            <Card area="coreplan">
              <CorePlanBlock proposal={proposal} active={active} />
            </Card>
          )}

          {r && r.watch.length > 0 && (
            <Card title="Watch next month" area="watch">
              <ul className="mt-3 divide-y divide-line">
                {r.watch.map((w) => (
                  <li key={w} className="py-2.5 text-[15px]">
                    {w}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {r && f && (
            <Card title="Satellite, position by position" area="satellite">
              <ul className="mt-2 divide-y divide-line">
              {r.positions.map((p) => {
                const h = f.holdings.find((x) => x.isin === p.isin);
                const s = r.research.stocks.find((x) => x.isin === p.isin);
                return (
                  <li key={p.isin} className="py-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="text-[17px] font-medium">
                        {h?.name ?? s?.name ?? p.isin}
                        <span className="ml-3 text-sm font-normal text-muted">
                          Verdict: <span className="font-medium text-text">{VERDICT[p.verdict]}</span>
                        </span>
                      </p>
                      {h && (
                        <p className="text-sm tabular-nums text-muted">
                          {eur(h.value_eur)}
                          {h.gain_pct !== null && (
                            <span className={h.gain_pct >= 0 ? "text-gain" : "text-loss"}>
                              {" "}
                              {h.gain_pct >= 0 ? "+" : "−"}
                              {pct(Math.abs(h.gain_pct))}
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    <p className="mt-1.5 max-w-[70ch] text-[15px]">{p.one_liner}</p>
                    <p className="mt-1 text-xs text-faint">{p.size_note}</p>
                    {s && <StockResearch s={s} />}
                  </li>
                );
              })}
              </ul>
            </Card>
          )}

          {r && (
            <Card title="Core" area="core">
            <p className="mt-4 max-w-[70ch] text-[15px]">{r.core.assessment}</p>
            <p className="mt-2 max-w-[70ch] text-sm text-muted">{r.core.currency_note}</p>
            {r.core.overlap.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm text-muted">Stocks you also own through the core</h4>
                <ul className="mt-2 divide-y divide-line">
                  {r.core.overlap.map((o) => (
                    <li key={`${o.stock}-${o.fund}`} className="flex items-baseline justify-between gap-4 py-2 text-[15px]">
                      <span>
                        {o.stock} <span className="text-sm text-faint">in {o.fund}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-muted">{pct(o.weight_pct)} of the fund</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {r.research.funds.map((fund) => (
              <FundFacts key={fund.isin} fund={fund} />
            ))}
            </Card>
          )}

          {history.length > 1 && (
            <Card title="Earlier reports" area="history">
              <ul className="mt-3 divide-y divide-line">
                {history.map((h) => (
                  <li key={h.id}>
                    <Link
                      href={`/finance/analyst?id=${h.id}`}
                      aria-current={current?.id === h.id ? "page" : undefined}
                      className="-mx-2 flex items-baseline justify-between gap-4 rounded-md px-2 py-2.5 hover:bg-surface-2"
                    >
                      <span className="min-w-0 truncate text-[15px]">{h.headline ?? (h.status === "failed" ? "Didn’t finish" : "Running…")}</span>
                      <span className={`shrink-0 text-sm ${current?.id === h.id ? "text-dawn" : "text-faint"}`}>{day(h.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </Bento>
      </div>

      {r && (
        <p className="mt-10 max-w-[70ch] text-xs text-faint">
          Analysis against your own rules, not licensed financial advice. LifeOS never places trades; every buy or sell is
          yours to decide in DEGIRO. Numbers about your portfolio come from LifeOS; market facts come from the linked
          sources, dated as shown.
        </p>
      )}
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "gain" | "loss" }) {
  return (
    <div>
      <dt className="text-xs text-faint">{label}</dt>
      <dd className={`text-2xl font-semibold tabular-nums tracking-tight ${tone === "gain" ? "text-gain" : tone === "loss" ? "text-loss" : ""}`}>
        {value}
      </dd>
    </div>
  );
}

function SourceLink({ url, date }: { url: string; date: string }) {
  if (!url) return <span className="text-faint">{date}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-faint underline-offset-4 hover:text-muted hover:underline focus-visible:outline-2 focus-visible:outline-dawn"
    >
      {host(url)}, {date}
      <ExternalLink className="size-3" aria-hidden="true" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

function StockResearch({ s }: { s: Stock }) {
  const rows = [
    { label: "Results", ...s.latest_results },
    { label: "Valuation", ...s.valuation },
    ...s.news.map((n) => ({ label: "News", ...n })),
  ];
  return (
    <details className="group mt-3">
      <summary className="cursor-pointer list-none text-sm text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-dawn">
        <span className="group-open:hidden">Show the research</span>
        <span className="hidden group-open:inline">Hide the research</span>
      </summary>
      <div className="mt-3 max-w-[70ch] space-y-4 border-l border-line pl-4 text-[15px]">
        <p className="text-muted">{s.business}</p>
        <dl className="space-y-3">
          {rows.map((row, i) => (
            <div key={i}>
              <dt className="text-xs text-faint">{row.label}</dt>
              <dd>
                {row.text} <span className="text-xs"><SourceLink url={row.source_url} date={row.date} /></span>
              </dd>
            </div>
          ))}
        </dl>
        <div>
          <p className="text-xs text-faint">Does the case still hold?</p>
          <p>{s.thesis_check}</p>
        </div>
        {s.risks.length > 0 && (
          <div>
            <p className="text-xs text-faint">Risks</p>
            <ul className="list-disc pl-5 marker:text-faint">
              {s.risks.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}

function FundFacts({ fund }: { fund: Fund }) {
  const facts = [
    { label: "Tracks", value: fund.index_tracked },
    { label: "Yearly cost (TER)", value: fund.ter_pct === null ? "unknown" : `${fund.ter_pct.toLocaleString("nl-NL", { maximumFractionDigits: 2 })}%` },
    { label: "Companies", value: fund.holdings_count === null ? "unknown" : fund.holdings_count.toLocaleString("nl-NL") },
    { label: "Dividends", value: fund.distribution === "distributing" ? "Paid out" : fund.distribution === "accumulating" ? "Reinvested" : "unknown" },
  ];
  return (
    <div className="mt-8">
      <h4 className="text-[15px] font-medium">{fund.name}</h4>
      <dl className="mt-2 grid max-w-2xl grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-4">
        {facts.map((x) => (
          <div key={x.label}>
            <dt className="text-xs text-faint">{x.label}</dt>
            <dd className="text-[15px]">{x.value}</dd>
          </div>
        ))}
      </dl>
      {fund.top_holdings.length > 0 && (
        <p className="mt-3 max-w-[70ch] text-sm text-muted">
          Biggest holdings: {fund.top_holdings.slice(0, 6).map((h) => `${h.name} ${pct(h.weight_pct)}`).join(", ")}.
        </p>
      )}
      {fund.regions.length > 0 && (
        <p className="mt-1 max-w-[70ch] text-sm text-muted">
          Regions: {fund.regions.slice(0, 4).map((x) => `${x.region} ${pct(x.weight_pct)}`).join(", ")}.
        </p>
      )}
      <p className="mt-2 text-xs">
        {fund.sources.slice(0, 2).map((s) => (
          <span key={s.url} className="mr-3">
            <SourceLink url={s.url} date={s.date} />
          </span>
        ))}
        {fund.cached && <span className="text-faint">Fund facts from an earlier search, refreshed every 3 months.</span>}
      </p>
    </div>
  );
}

function CorePlanBlock({ proposal, active }: { proposal?: CorePlan; active?: CorePlan }) {
  const plan = proposal ?? active;
  if (!plan) return null;
  return (
    <section aria-labelledby="coreplan" className={proposal ? "rounded-md border border-dawn/40 px-4 py-4" : ""}>
      <h3 id="coreplan" className="text-sm text-muted">{proposal ? "Proposed core make-up" : "Your core make-up"}</h3>
      <ul className="mt-3 space-y-3">
        {plan.plan.map((x) => (
          <li key={x.name}>
            <p className="flex items-baseline justify-between gap-4 text-[15px]">
              <span>{x.name}</span>
              <span className="shrink-0 tabular-nums">{pct(x.share_of_core_pct)}</span>
            </p>
            {x.isin && <p className="text-xs text-faint">{x.isin}</p>}
            <p className="mt-0.5 text-sm text-muted">{x.why}</p>
          </li>
        ))}
      </ul>
      {proposal?.reasoning && <p className="mt-3 text-sm text-muted">{proposal.reasoning}</p>}
      {proposal && <CorePlanDecision id={proposal.id} />}
    </section>
  );
}
