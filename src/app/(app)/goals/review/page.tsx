import Link from "next/link";
import { Bento, Card, row, rows } from "@/components/Card";
import { Markdown } from "@/components/Markdown";
import { hasDatabase } from "@/lib/supabase";
import { hasAnthropic } from "@/modules/finance/coach";
import { WaitForReport } from "@/modules/finance/CheckinParts";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { getPastReviews, getPriorities, getReview, reviewWeekFor, type Verdict } from "@/modules/goals/review";
import { DecidePriorities, PriorityList, RunReview } from "@/modules/goals/ReviewParts";
import { AREAS, ON_TRACK } from "@/modules/goals/types";

export const dynamic = "force-dynamic";

const day = (ymd: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
const weekLabel = (monday: string) => `${day(monday)} – ${day(addDays(monday, 6))}`;
const pct = (n: number) => `${Math.round(n * 100)}%`;

const VERDICT: Record<Verdict, { label: string; className: string }> = {
  on_track: { label: "On track", className: "text-gain" },
  behind: { label: "Behind", className: "text-text" },
  off_track: { label: "Off track", className: "text-muted" },
  not_started: { label: "Not started", className: "text-faint" },
  no_data: { label: "No data", className: "text-faint" },
};

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const today = amsterdamYmd(new Date());
  const [review, past] = await Promise.all([getReview(id && UUID.test(id) ? id : undefined), getPastReviews()]);
  const latest = !id;
  const nextWeek = review ? addDays(review.week, 7) : null;
  const priorities = nextWeek ? await getPriorities(nextWeek) : [];
  const proposed = priorities.filter((p) => p.status === "proposed");
  const accepted = priorities.filter((p) => p.status === "accepted");
  const report = review?.status === "done" ? review.report : null;
  const scores = review?.facts?.scores ?? [];
  const last = scores.at(-1);
  const score = last && last.total ? last.done / last.total : null;

  const canRun = hasDatabase() && hasAnthropic();
  const due = reviewWeekFor(today);
  const runLabel = review && review.week === due ? "Run it again" : "Review the week now";
  const runNote = !hasDatabase()
    ? "Sample mode: connect Supabase to run a review."
    : !hasAnthropic()
      ? "Add the Anthropic API key first."
      : `Runs on its own every Sunday at 19:00 and sends a notification. By hand it reviews ${weekLabel(due)}. About US$ 1.`;

  const phone = rows(row(["week", 2]), row(["goals", 2]), row(["next", 2]), row(["patterns", 2]), row(["earlier", 2]));
  const desktop = rows(row(["week", 12]), row(["goals", 7], ["next", 5]), row(["patterns", 7], ["earlier", 5]));

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Review</h1>
      <p className="mt-2 max-w-[62ch] text-muted">
        Every Sunday at 19:00 the goal coach looks back at your week and sets up the next one: a verdict per goal, what it
        noticed in your journal and data, and three priorities you accept or change.
      </p>
      {!hasDatabase() && (
        <p className="mt-4 inline-block rounded-md border border-line px-2.5 py-1 text-xs text-muted">Showing an example review.</p>
      )}

      {!review ? (
        <Card title="No review yet" className="mt-8 max-w-2xl">
          <p className="mt-3 text-muted">The first one arrives on Sunday at 19:00. You can also run it now.</p>
          <div className="mt-4">
            <RunReview disabled={!canRun} label={runLabel} note={runNote} />
          </div>
        </Card>
      ) : (
        <div className="mt-8">
          <Bento phone={phone} desktop={desktop}>
            <Card size="hero" area="week" title={`Week of ${weekLabel(review.week)}`} meta={latest ? undefined : <Link href="/goals/review" className="rounded hover:text-text focus-visible:outline-2 focus-visible:outline-dawn">Latest review</Link>}>
              {review.status === "running" && (
                <div className="mt-4">
                  <WaitForReport text="The goal coach is going through your week…" />
                </div>
              )}
              {review.status === "failed" && (
                <p role="status" className="mt-4 text-loss">
                  The review didn’t come through: {review.error ?? "unknown error"}
                </p>
              )}
              {report && (
                <div className="mt-4 flex flex-col gap-8 lg:flex-row lg:justify-between">
                  <div className="min-w-0 max-w-[62ch]">
                    <p className="text-2xl font-semibold tracking-tight sm:text-3xl">{report.headline}</p>
                    {report.restart && (
                      <div className="mt-5 rounded-[18px] border border-dawn/40 px-4 py-3">
                        <p className="text-sm text-dawn">Start here</p>
                        <p className="mt-1 text-[15px]">{report.restart}</p>
                      </div>
                    )}
                    <Markdown text={report.summary} className="mt-5 font-serif text-[1.15rem] leading-[1.65] text-text/90" />
                  </div>
                  <div className="shrink-0 lg:w-56 lg:text-right">
                    <p className="text-sm text-muted">{review.facts?.week.warm_up ? "Warm-up week" : "Weekly actions"}</p>
                    <p className={`text-5xl font-semibold tabular-nums tracking-tight ${score === null ? "text-faint" : score >= ON_TRACK ? "text-gain" : "text-text"}`}>
                      {score === null ? "–" : pct(score)}
                    </p>
                    <p className="text-sm text-muted">{last?.total ? `${last.done} of ${last.total} done` : "Nothing counted yet"}</p>
                    {scores.length > 1 && (
                      <ol aria-label="Earlier weeks" className="mt-4 flex h-8 items-end gap-1.5 lg:justify-end">
                        {scores.map((s) => {
                          const v = s.total ? s.done / s.total : null;
                          return (
                            <li
                              key={s.monday}
                              title={`${weekLabel(s.monday)}: ${v === null ? "nothing counted" : pct(v)}`}
                              style={{ height: `${Math.max(12, Math.round((v ?? 0) * 100))}%` }}
                              className={`w-3 rounded-sm ${v === null ? "bg-surface-2" : v >= ON_TRACK ? "bg-gain" : v > 0 ? "bg-muted/60" : "bg-line"}`}
                            >
                              <span className="sr-only">{`${weekLabel(s.monday)}: ${v === null ? "nothing counted" : pct(v)}`}</span>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                </div>
              )}
              {latest && review.status !== "running" && (
                <div className="mt-6 border-t border-line pt-4">
                  <RunReview disabled={!canRun} label={runLabel} note={runNote} />
                </div>
              )}
            </Card>

            <Card area="goals" title="Per goal">
              {report?.goals.length ? (
                <ul className="mt-3 divide-y divide-line">
                  {report.goals.map((g) => (
                    <li key={g.area} className="py-3">
                      <p className="flex items-baseline justify-between gap-3">
                        <span className="font-medium">{AREAS[g.area]}</span>
                        <span className={`text-sm ${VERDICT[g.verdict].className}`}>{VERDICT[g.verdict].label}</span>
                      </p>
                      <p className="mt-1 text-[15px] text-muted">{g.line}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-faint">Appears with the review.</p>
              )}
            </Card>

            <Card area="next" title={nextWeek ? `Priorities, ${weekLabel(nextWeek)}` : "Priorities"} meta={accepted.length ? `${accepted.filter((p) => p.done).length} of ${accepted.length} done` : undefined}>
              {proposed.length ? (
                <>
                  <p className="mt-3 text-muted">Three priorities the coach proposes. Keep, reword or drop them.</p>
                  <DecidePriorities items={proposed} />
                </>
              ) : accepted.length ? (
                <PriorityList items={accepted} />
              ) : (
                <p className="mt-3 text-faint">{review.status === "running" ? "The coach is picking three priorities…" : "No priorities for this week."}</p>
              )}
            </Card>

            <Card area="patterns" title="What the coach noticed">
              {report?.patterns.length ? (
                <ul className="mt-3 divide-y divide-line">
                  {report.patterns.map((p, i) => (
                    <li key={i} className="py-3 text-[15px] text-text/90">
                      {p}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-faint">Appears with the review.</p>
              )}
            </Card>

            <Card area="earlier" title="Earlier reviews">
              {past.length ? (
                <ul className="mt-3 divide-y divide-line">
                  {past.map((r) => (
                    <li key={r.id}>
                      <Link
                        href={`/goals/review?id=${r.id}`}
                        aria-current={r.id === review.id ? "page" : undefined}
                        className="-mx-2 block rounded-md px-2 py-2.5 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-dawn"
                      >
                        <span className={`block text-[15px] ${r.id === review.id ? "text-dawn" : ""}`}>{r.headline || "Review"}</span>
                        <span className="text-xs text-faint">Week of {weekLabel(r.week)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-faint">Your reviews collect here, one per week.</p>
              )}
            </Card>
          </Bento>
        </div>
      )}
    </>
  );
}
