import { Bento, Card, row, rows } from "@/components/Card";
import { eur, kg } from "@/lib/format";
import { CYCLE_WEEKS } from "@/modules/goals/cycles";
import { getGoalsPage } from "@/modules/goals/data";
import { GoalActions, MeasureRow } from "@/modules/goals/GoalParts";
import { NotificationsCard } from "@/modules/goals/NotificationsCard";
import { getPriorities } from "@/modules/goals/review";
import { PriorityList } from "@/modules/goals/ReviewParts";
import { mondayOf } from "@/modules/goals/cycles";
import { AREAS, ON_TRACK, type GoalView, type WeekScore } from "@/modules/goals/types";

export const dynamic = "force-dynamic";

const day = (ymd: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) =>
  new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
const pct = (n: number) => `${Math.round(n * 100)}%`;

export default async function GoalsPage() {
  const { today, cycle, goals, weeks, thisWeek, isSample } = await getGoalsPage();
  const priorities = await getPriorities(mondayOf(today));
  const accepted = priorities.filter((p) => p.status === "accepted");
  const proposed = priorities.some((p) => p.status === "proposed");
  const drafts = goals.filter((g) => g.status === "draft").length;
  const score = thisWeek.total ? thisWeek.done / thisWeek.total : null;
  const cycleNo = Math.max(1, cycle.cycle);
  const cycleLabel = `Cycle ${cycleNo}`;

  const ids = goals.map((_, i) => `goal${i + 1}`);
  const pairs: [string, number][][] = [];
  for (let i = 0; i < ids.length; i += 2) pairs.push([[ids[i], 6], [ids[i + 1] ?? ids[i], 6]]);
  const phone = rows(row(["cycle", 2]), row(["focus", 2]), ...ids.map((id) => row([id, 2])), row(["slip", 2]), row(["notify", 2]));
  const desktop = rows(row(["cycle", 12]), row(["focus", 12]), ...pairs.map((p) => row(...p)), row(["slip", 12]), row(["notify", 12]));

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Goals</h1>
      <p className="mt-2 max-w-[62ch] text-muted">
        One goal per area for 2027, worked in 12-week cycles. Each week counts what you did, not where you ended up.
      </p>
      {isSample && (
        <p className="mt-4 inline-block rounded-md border border-line px-2.5 py-1 text-xs text-muted">
          Showing example goals. Yours appear here once Supabase is connected.
        </p>
      )}

      {goals.length === 0 ? (
        <Card title="No goals yet" className="mt-8 max-w-2xl">
          <p className="mt-3 text-muted">Your goals for 2027 appear here once they’re set.</p>
        </Card>
      ) : (
        <div className="mt-8">
          <Bento phone={phone} desktop={desktop}>
            <Card size="hero" area="cycle" title={cycle.cycle === 0 ? "Before cycle 1" : cycle.week === 13 ? `${cycleLabel}: review week` : cycleLabel}>
              <div className="mt-4 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    {cycle.cycle === 0
                      ? `Starts Monday ${day(cycle.start)}`
                      : cycle.week === 13
                        ? "Look back, then plan the next 12 weeks"
                        : `Week ${cycle.week} of ${CYCLE_WEEKS}`}
                  </p>
                  <p className="mt-1 text-muted">
                    {cycle.cycle === 0
                      ? `In ${cycle.startsIn} days. Until then it’s warm-up: ${drafts ? "approve your goals and " : ""}try ticking your measures.`
                      : `Ends ${day(cycle.end, { weekday: "long", day: "numeric", month: "long" })}.`}
                  </p>
                  {drafts > 0 && (
                    <p className="mt-3 text-sm text-dawn">
                      {drafts === 1 ? "1 goal is" : `${drafts} goals are`} still a draft. Approve to start counting {drafts === 1 ? "it" : "them"}.
                    </p>
                  )}
                </div>
                <div className="lg:text-right">
                  <p className="text-sm text-muted">{cycle.cycle === 0 ? "Warm-up week" : "This week"}</p>
                  <p className={`text-5xl font-semibold tabular-nums tracking-tight ${score === null ? "text-faint" : score >= ON_TRACK ? "text-gain" : "text-text"}`}>
                    {score === null ? "–" : pct(score)}
                  </p>
                  <p className="text-sm text-muted">
                    {thisWeek.total ? `${thisWeek.done} of ${thisWeek.total} weekly actions done` : "Nothing to count yet"}
                  </p>
                </div>
              </div>
              <WeekStrip weeks={weeks} />
            </Card>

            <Card
              area="focus"
              title="This week’s priorities"
              href="/goals/review"
              hrefLabel="Review"
              meta={accepted.length ? `${accepted.filter((p) => p.done).length} of ${accepted.length} done` : undefined}
            >
              {accepted.length ? (
                <PriorityList items={accepted} />
              ) : (
                <p className="mt-3 max-w-[62ch] text-muted">
                  {proposed
                    ? "The goal coach proposed three priorities for this week. Accept or change them on the Review page."
                    : "Every Sunday at 19:00 the goal coach reviews your week and proposes three priorities for the next. They show up here once you accept them."}
                </p>
              )}
            </Card>

            {goals.map((g, i) => (
              <GoalCard key={g.id} goal={g} area={ids[i]} cycleLabel={cycleLabel} />
            ))}

            <Card title="When you slip" area="slip">
              <p className="mt-3 max-w-[62ch] text-muted">
                Never miss twice. One bad day is noise; two in a row starts a pattern. When you feel the slide, do these
                four, each under ten minutes, in this order:
              </p>
              <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Shower, then walk outside", "Ten minutes. Moving your body is the fastest way out of a slump."],
                  ["Log your next meal", "Whatever it is. No clean restart, no new diet, just log it."],
                  ["Reach out to one person", "Reply to one message, or text a friend."],
                  ["Pick a time to train", "Put the next session in your calendar, even a light one."],
                ].map(([t, d], i) => (
                  <li key={t} className="rounded-[14px] bg-ink/50 px-4 py-3.5">
                    <p className="text-sm tabular-nums text-faint">{i + 1}</p>
                    <p className="mt-1 text-[15px]">{t}</p>
                    <p className="mt-1 text-sm text-muted">{d}</p>
                  </li>
                ))}
              </ol>
            </Card>

            <Card title="Notifications" area="notify">
              <NotificationsCard />
            </Card>
          </Bento>
        </div>
      )}
    </>
  );
}

/** The 12 weeks of the cycle: green at 85% or more, the current week outlined. */
function WeekStrip({ weeks }: { weeks: WeekScore[] }) {
  return (
    <div className="mt-8">
      <ol className="grid grid-cols-12 gap-1 sm:gap-1.5" aria-label="Weekly scores this cycle">
        {weeks.map((w, i) => {
          const tone =
            w.score === null
              ? "border border-line bg-ink/40"
              : w.score >= ON_TRACK
                ? "bg-gain"
                : w.score > 0
                  ? "bg-gain/35"
                  : "bg-loss/40";
          return (
            <li key={w.monday}>
              <span
                className={`block h-9 rounded-md sm:h-11 ${tone} ${w.current ? "outline outline-2 outline-offset-2 outline-dawn" : ""}`}
                title={`Week ${i + 1}${w.score === null ? "" : `: ${pct(w.score)}`}`}
              />
              <span className="mt-1.5 block text-center text-[11px] tabular-nums text-faint">{i + 1}</span>
              <span className="sr-only">
                Week {i + 1}, {w.score === null ? "not started" : pct(w.score)}
                {w.current ? " (this week)" : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs text-faint">Green weeks hit 85% or more of what you planned. That’s on track.</p>
    </div>
  );
}

function GoalCard({ goal: g, area, cycleLabel }: { goal: GoalView; area: string; cycleLabel: string }) {
  const draft = g.status === "draft";
  const p = g.progress;
  const share = p && g.targetUnit === "eur" && g.targetValue && Number.isFinite(p.current) ? Math.min(1, Math.max(0, p.current / g.targetValue)) : null;
  return (
    <Card
      title={AREAS[g.area]}
      area={area}
      meta={
        draft ? (
          <span className="rounded-full border border-dawn/50 px-2 py-0.5 text-dawn">Draft</span>
        ) : (
          <span>by {day(g.due, { day: "numeric", month: "short", year: "numeric" })}</span>
        )
      }
    >
      <h3 className="mt-3 text-xl font-semibold leading-snug tracking-tight">{g.title}</h3>
      {g.why && <p className="mt-2 max-w-[60ch] font-serif text-[1.05rem] leading-[1.55] text-muted">{g.why}</p>}

      {share !== null && p && (
        <div className="mt-5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="tabular-nums">
              {eur(p.current)} <span className="text-faint">of {eur(g.targetValue!)}</span>
            </span>
            <span className="tabular-nums text-muted">{pct(share)}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/60" role="meter" aria-valuemin={0} aria-valuemax={g.targetValue!} aria-valuenow={Math.round(p.current)} aria-label="Progress">
            <div className="h-full rounded-full bg-gain" style={{ width: `${share * 100}%` }} />
          </div>
          {(p.asOf || p.note) && (
            <p className="mt-1.5 text-xs text-faint">
              {p.asOf ? `Balances up to ${day(p.asOf, { day: "numeric", month: "short" })}. ` : ""}
              {p.note}
            </p>
          )}
        </div>
      )}
      {g.targetUnit === "kg" && p && Number.isFinite(p.current) && (
        <div className="mt-5">
          <p className="text-sm">
            <span className="text-2xl font-semibold tabular-nums tracking-tight">{kg(Math.round(p.current * 10) / 10)}</span>{" "}
            <span className="text-faint">7-day average, goal {kg(g.targetValue!)}</span>
          </p>
          {p.note && <p className="mt-1 text-sm tabular-nums text-muted">{p.note}</p>}
        </div>
      )}
      {share === null && p?.note && !Number.isFinite(p.current) && <p className="mt-4 text-xs text-faint">{p.note}</p>}

      {g.cycleTarget && (
        <p className="mt-5 rounded-[14px] bg-ink/50 px-4 py-3 text-[15px]">
          <span className="text-muted">{cycleLabel}: </span>
          {g.cycleTarget}
        </p>
      )}

      {g.measures.length > 0 && (
        <ul className="mt-3 divide-y divide-line" aria-label="Lead measures">
          {g.measures.map((m) => (
            <MeasureRow key={m.id} m={m} disabled={draft} />
          ))}
        </ul>
      )}
      {g.evidence && <p className="mt-3 text-xs text-faint">How you’ll know: {g.evidence}</p>}

      <GoalActions goal={g} cycleLabel={cycleLabel} />
    </Card>
  );
}
