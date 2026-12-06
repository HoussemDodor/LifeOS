import Link from "next/link";
import { after } from "next/server";
import { Bento, Card, row, rows } from "@/components/Card";
import { Markdown } from "@/components/Markdown";
import { OpenChat } from "@/modules/finance/ChatBubble";
import { eur } from "@/lib/format";
import { hasDatabase } from "@/lib/supabase";
import { hasNotion as hasNotionTasks } from "@/lib/notion";
import { NewPromises, RunCheckin, TargetProposal, UndoChange, WaitForReport } from "@/modules/finance/CheckinParts";
import { hasAnthropic } from "@/modules/finance/coach";
import { getCheckinPage } from "@/modules/finance/checkin-data";
import { monthToReview } from "@/modules/finance/facts";
import { SavingsTask } from "@/modules/finance/ActionParts";
import { extractActions, getReportActions, savingsTaskAdded } from "@/modules/finance/report-actions";
import { dayLabel, sampleActions, YourActions } from "@/modules/finance/YourActions";

export const dynamic = "force-dynamic";
// The coach runs in the background after the button is pressed; give it room.
export const maxDuration = 300;

const monthName = (ym: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESULT = { hit: "Hit", partly: "Partly", missed: "Missed" } as const;

export default async function CheckinPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const { current, history, target } = await getCheckinPage(id && UUID.test(id) ? id : undefined);
  const month = monthToReview();
  const proposal = target.find((t) => t.status === "proposed");
  const active = target.find((t) => t.status === "active");
  const r = current?.report;
  const f = current?.facts;
  const ready = hasDatabase() && hasAnthropic();
  const doneForMonth = history.some((h) => h.month === month && h.status === "done");

  const report = current?.status === "done" && r ? r : null;

  // One-off actions from this report (picked out once, in the background, if that never ran).
  const actions = report && current && hasDatabase() ? await getReportActions(current.id, { month: current.month, currentMonth: month }) : null;
  const runNow = Boolean(actions?.needsRun && hasAnthropic());
  if (runNow && current && report) after(() => extractActions(current.id, "coach", report));
  const actionsView = !hasDatabase() && report ? sampleActions("coach") : actions && { items: runNow ? null : actions.items, running: actions.running || runNow };
  const showActions = Boolean(actionsView && (actionsView.running || (actionsView.items?.length ?? 0) > 0));
  const savings = report && active && !proposal && hasNotionTasks() ? await savingsTaskAdded(active.id) : null;
  const side = report
    ? ([
        (proposal || active) && "target",
        current!.scoredPromises.length > 0 && "scored",
        current!.newPromises.length > 0 && "promises",
        report.savings_ideas.length > 0 && "ideas",
        current!.changes.length > 0 && "changes",
      ].filter(Boolean) as string[])
    : [];
  const status = current?.status === "running" || current?.status === "failed" || (!current && hasDatabase());
  const phone = rows(
    row(["run", 2]),
    row([status && "status", 2]),
    row([!!report && "head", 2]),
    row([showActions && "actions", 2]),
    row([!!report && "brief", 2]),
    ...side.map((x) => row([x, 2])),
    row([history.length > 1 && "history", 2]),
  );
  const desktop = rows(
    row(["run", 12]),
    row([status && "status", 12]),
    row([!!report && "head", 12]),
    row([showActions && "actions", 12]),
    ...(report ? (side.length ? side.map((x) => row(["brief", 8], [x, 4])) : [row(["brief", 12])]) : []),
    row([history.length > 1 && "history", 12]),
  );

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Spending</h1>
      <p className="mt-2 max-w-[62ch] text-muted">
        Once a month your spending coach checks in on last month: where the money went, what to cut, and whether you
        kept your promises.
      </p>
      {!hasDatabase() && (
        <p className="mt-4 inline-block rounded-md border border-line px-2.5 py-1 text-xs text-muted">
          Showing an example report. Your own appears here after your first check-in.
        </p>
      )}

      <div className="mt-8">
        <Bento phone={phone} desktop={desktop}>
          <Card area="run">
            <RunCheckin
              month={monthName(month)}
              disabled={!ready || current?.status === "running"}
              label={doneForMonth ? `Run ${monthName(month)} again` : `Run check-in for ${monthName(month)}`}
            />
            {hasDatabase() && !hasAnthropic() && (
              <div className="mt-4 max-w-[62ch] rounded-md border border-line px-4 py-3 text-sm text-muted">
                <p className="text-text">One-time setup: an Anthropic API key</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 marker:text-faint">
                  <li>On console.anthropic.com, create an API key and set a monthly spend limit (e.g. € 10).</li>
                  <li>
                    Paste it into <code className="text-text">.env.production.local</code> as{" "}
                    <code className="text-text">ANTHROPIC_API_KEY</code>.
                  </li>
                  <li>
                    Run <code className="text-text">node scripts/push-secrets.mjs ANTHROPIC_API_KEY</code> and ask Claude to
                    redeploy.
                  </li>
                </ol>
              </div>
            )}
          </Card>

          {status && (
            <Card area="status">
              {current?.status === "running" && <WaitForReport />}
              {current?.status === "failed" && (
                <p role="status" className="text-loss">
                  The {monthName(current.month)} check-in didn’t finish: {current.error ?? "unknown error"}
                </p>
              )}
              {!current && <p className="text-muted">No check-ins yet. Upload last month’s exports on Finance, then press the button.</p>}
            </Card>
          )}

          {report && current && (
            <Card
              size="hero"
              area="head"
              title={monthName(current.month)}
              meta={
                current.finishedAt &&
                `written ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/Amsterdam" }).format(new Date(current.finishedAt))}`
              }
            >
              <p className="mt-3 max-w-[28ch] text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{report.headline}</p>
              {f && (
                <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3">
                  <Stat label="Spent" value={eur(f.review_month.spent)} />
                  <Stat label="Came in" value={eur(f.review_month.received)} />
                  <Stat label="Saved" value={eur(f.review_month.saved)} tone={f.review_month.saved >= 0 ? "gain" : "loss"} />
                  {f.target && (
                    <Stat
                      label={`Target ${eur(f.target.monthly_savings)}`}
                      value={f.target.hit ? "Hit" : "Missed"}
                      tone={f.target.hit ? "gain" : "loss"}
                    />
                  )}
                </dl>
              )}
              {f && !f.data_complete && (
                <p className="mt-3 text-sm text-dawn">Your data for this month stops at {f.data_until}, so the numbers may be low.</p>
              )}
            </Card>
          )}

          {showActions && actionsView && (
            <Card title="Your actions" area="actions">
              <YourActions actions={actionsView} />
            </Card>
          )}

          {report && (
            <Card title="The coach" area="brief" meta={<OpenChat agent="coach" label="Ask the coach" />}>
              <Markdown text={report.briefing} className="mt-4 max-w-[62ch] font-serif text-[1.15rem] leading-[1.65] text-text/90" />
              <p className="mt-6 text-xs text-faint">
                Written by Claude from your own transactions. LifeOS computes every total; the coach only interprets them.
              </p>
            </Card>
          )}

          {report && (proposal || active) && (
            <Card title="Savings target" area="target">
              <div className="mt-3">
                {proposal ? (
                  <TargetProposal id={proposal.id} amount={proposal.monthly_savings} reasoning={proposal.reasoning} />
                ) : (
                  active && (
                    <>
                      <p className="text-2xl font-semibold tabular-nums tracking-tight">
                        {eur(active.monthly_savings)} <span className="text-sm font-normal text-muted">a month</span>
                      </p>
                      {savings && (
                        <SavingsTask
                          targetId={active.id}
                          label={`Move ${eur(active.monthly_savings, Number.isInteger(active.monthly_savings) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })} to savings`}
                          dueLabel={dayLabel(savings.due)}
                          added={savings.added}
                        />
                      )}
                    </>
                  )
                )}
              </div>
            </Card>
          )}

          {report && current && current.scoredPromises.length > 0 && (
            <Card title="Last month’s promises" area="scored">
              <ul className="mt-3 divide-y divide-line">
                {current.scoredPromises.map((p) => (
                  <li key={p.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-4">
                      <p className="text-[15px]">{p.text}</p>
                      {p.result && (
                        <span className={`shrink-0 text-sm ${p.result === "hit" ? "text-gain" : p.result === "missed" ? "text-loss" : "text-muted"}`}>
                          {RESULT[p.result]}
                        </span>
                      )}
                    </div>
                    {p.evidence && <p className="mt-0.5 text-xs text-faint">{p.evidence}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {report && current && current.newPromises.length > 0 && (
            <Card title="Your promises for next month" area="promises">
              <p className="mt-1 text-xs text-faint">Accept the ones you’ll actually do. The next check-in scores them.</p>
              <div className="mt-3">
                <NewPromises promises={current.newPromises} />
              </div>
            </Card>
          )}

          {report && report.savings_ideas.length > 0 && (
            <Card title="Where you could save" area="ideas">
              <ul className="mt-3 divide-y divide-line">
                {report.savings_ideas.map((s) => (
                  <li key={s.idea} className="flex items-baseline justify-between gap-4 py-2.5">
                    <span className="text-[15px]">{s.idea}</span>
                    <span className="shrink-0 tabular-nums text-sm text-gain">{eur(s.eur_per_year)}/yr</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {report && current && current.changes.length > 0 && (
            <Card title="Categories the coach fixed" area="changes">
              <ul className="mt-3 divide-y divide-line">
                {current.changes.map((c) => (
                  <li key={c.id} className="flex items-baseline justify-between gap-4 py-2.5">
                    <div className="min-w-0">
                      <p className={`truncate text-[15px] ${c.undone ? "text-faint line-through" : ""}`}>{c.shop}</p>
                      <p className="text-xs text-faint">
                        {c.from ?? "Other"} → {c.to}
                        {c.reason && ` · ${c.reason}`}
                      </p>
                    </div>
                    {c.undone ? <span className="text-sm text-faint">Undone</span> : <UndoChange id={c.id} />}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {history.length > 1 && (
            <Card title="Earlier check-ins" area="history">
              <ul className="mt-3 divide-y divide-line">
                {history.map((h) => (
                  <li key={h.id}>
                    <Link
                      href={`/finance/spending?id=${h.id}`}
                      aria-current={current?.id === h.id ? "page" : undefined}
                      className="-mx-2 flex items-baseline justify-between gap-4 rounded-md px-2 py-2.5 hover:bg-surface-2"
                    >
                      <span className="min-w-0 truncate text-[15px]">{h.headline ?? (h.status === "failed" ? "Didn’t finish" : "Running…")}</span>
                      <span className={`shrink-0 text-sm ${current?.id === h.id ? "text-dawn" : "text-faint"}`}>{monthName(h.month)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </Bento>
      </div>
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
