import Link from "next/link";
import { Check, Dumbbell, Mail, TriangleAlert } from "lucide-react";
import { Bento, Card } from "@/components/Card";
import { Sparkline } from "@/components/Sparkline";
import { duration, kg, localHours, longDate, relativeDue, time } from "@/lib/format";
import { getTraining } from "@/modules/health/data";
import { HevySync } from "@/modules/health/HevySync";
import { clashesWith, weekdayOf, weekPlan, workoutOn, WEEKDAYS } from "@/modules/health/schedule";
import { getTrends } from "@/modules/finance/trends";
import { DayRibbon } from "@/modules/today/DayRibbon";
import { TaskList } from "@/modules/today/TaskList";
import { getTodayData } from "@/modules/today/data";
import { getHabits } from "@/modules/habits/data";
import { TodayHabits } from "@/modules/habits/TodayHabits";
import { getJournal, isWritten } from "@/modules/goals/data";
import { JournalForm } from "@/modules/goals/JournalForm";
import { alarmToday, SIGNAL_TEXT } from "@/modules/goals/spiral";
import { amsterdamYmd } from "@/modules/habits/streak";
import { openAlerts } from "@/modules/watch/watch";

export const dynamic = "force-dynamic";

function greeting(now: Date) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Amsterdam" }).format(now));
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export default async function TodayPage() {
  const now = new Date();
  const [{ briefing, fromYesterday, tasks, isSample }, habitsData, trends, training, journal, alarm, watched] = await Promise.all([
    getTodayData(now),
    // Habits and money are side cards: if the database is unreachable, Today still loads.
    getHabits(now).catch((err) => (console.error(err), null)),
    getTrends(now).catch((err) => (console.error(err), null)),
    getTraining(now).catch((err) => (console.error(err), null)),
    getJournal(now).catch((err) => (console.error(err), null)),
    alarmToday(amsterdamYmd(now)).catch(() => null),
    openAlerts().catch((err) => (console.error(err), [])),
  ]);
  // Failure alerts from the hourly check; a missing brief clears as soon as it's here.
  const alerts = watched.filter((a) => !(a.key.startsWith("brief:") && briefing && !fromYesterday && !isSample));
  const trained = training?.workouts.find((w) => w.day === training.today);
  const actionEmails = briefing?.emails.filter((e) => e.needsAction) ?? [];
  // Before 16:30 the brief on screen is yesterday's, so today's events are its "tomorrow" list.
  const events = (fromYesterday ? briefing?.tomorrowEvents : briefing?.events) ?? [];
  const tomorrowEvents = (!fromYesterday && briefing?.tomorrowEvents) || [];
  const todayProse = fromYesterday ? briefing?.tomorrowProse : briefing?.prose;
  const tomorrowProse = fromYesterday ? undefined : briefing?.tomorrowProse;
  const workout = workoutOn(now);
  const clashes = clashesWith(workout, events, localHours);
  const next = nextSession(now);
  const worth = netWorthGlance(trends);

  const hasTomorrow = !!(tomorrowProse || tomorrowEvents.length);
  // The evening entry: from 21:30 until it's written; earlier in the day only to catch up a missed yesterday.
  const evening = localHours(now) >= 21.5;
  const journalDay = journal
    ? evening && !isWritten(journal.open[0])
      ? journal.open[0].day
      : !evening && journal.history.length > 0 && !isWritten(journal.open[1])
        ? journal.open[1].day
        : null
    : null;
  // Card placement. Phone: 2 columns; desktop: 12.
  const phone = [
    ...(alerts.length ? [["watch", "watch"]] : []),
    ...(alarm ? [["reset", "reset"]] : []),
    ...(journalDay ? [["journal", "journal"]] : []),
    ["agenda", "agenda"],
    ["brief", "brief"],
    worth ? ["worth", "train"] : ["train", "train"],
    ["tasks", "tasks"],
    ...(habitsData ? [["habits", "habits"]] : []),
    ...(hasTomorrow ? [["tomorrow", "tomorrow"]] : []),
  ];
  const side = habitsData ? "habits" : "tasks";
  const glance = worth ? [...Array(3).fill("worth"), ...Array(3).fill("train")] : Array(6).fill("train");
  const desktop = [
    ...(alerts.length ? [Array(12).fill("watch")] : []),
    ...(alarm ? [Array(12).fill("reset")] : []),
    ...(journalDay ? [Array(12).fill("journal")] : []),
    Array(12).fill("agenda"),
    [...Array(8).fill("brief"), ...Array(4).fill("tasks")],
    [...Array(8).fill("brief"), ...Array(4).fill(side)],
    hasTomorrow
      ? [...Array(6).fill("tomorrow"), ...glance]
      : worth
        ? [...Array(6).fill("worth"), ...Array(6).fill("train")]
        : Array(12).fill("train"),
  ];

  return (
    <>
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{greeting(now)}, Houssem</h1>
        <p className="text-muted">{longDate(now)}</p>
      </header>

      {isSample && (
        <p className="mt-4 inline-block rounded-md border border-line px-2.5 py-1 text-xs text-muted">
          Showing sample data. Add your Notion key to see your own day.
        </p>
      )}

      <div className="mt-8">
        <Bento phone={phone} desktop={desktop}>
          {alerts.length > 0 && (
            <Card title={alerts.length === 1 ? "Something needs a look" : `${alerts.length} things need a look`} area="watch">
              <ul className="mt-3 divide-y divide-line">
                {alerts.map((a) => (
                  <li key={a.key} className="flex gap-3 py-3 first:pt-1 last:pb-0">
                    <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-loss" />
                    <div className="min-w-0">
                      <p className="font-medium">{a.title}</p>
                      <p className="mt-0.5 max-w-[62ch] text-sm text-muted">{a.body}</p>
                      {a.href &&
                        (a.href.startsWith("http") ? (
                          <a href={a.href} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm text-dawn underline-offset-4 hover:underline">
                            Open Claude routines
                          </a>
                        ) : (
                          <Link href={a.href} className="mt-1 inline-block text-sm text-dawn underline-offset-4 hover:underline">
                            Go to {a.href.charAt(1).toUpperCase() + a.href.slice(2)}
                          </Link>
                        ))}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {alarm && (
            <Card title="Small reset today" area="reset" href="/goals" hrefLabel="Goals">
              <p className="mt-3 max-w-[62ch] text-muted">
                {alarm.length ? `LifeOS noticed ${alarm.map((s) => SIGNAL_TEXT[s]).join(", ")}. ` : ""}
                No clean restart needed. Just these, each under ten minutes:
              </p>
              <ol className="mt-4 grid gap-2 sm:grid-cols-2">
                {["Shower, then walk outside for ten minutes", "Log your next meal, whatever it is", "Reply to one message, or text a friend", "Pick a time for your next training"].map((t, i) => (
                  <li key={t} className="flex gap-3 rounded-[14px] bg-ink/50 px-4 py-3 text-[15px]">
                    <span className="tabular-nums text-faint">{i + 1}</span>
                    {t}
                  </li>
                ))}
              </ol>
            </Card>
          )}

          {journal && journalDay && (
            <Card
              title={journalDay === journal.today ? "Tonight’s journal" : "Yesterday’s journal is still open"}
              area="journal"
              href="/goals/journal"
              hrefLabel="Journal"
            >
              <JournalForm open={journal.open} today={journal.today} startDay={journalDay} />
            </Card>
          )}

          <Card title="Your day" area="agenda">
            <div className="mt-5">
              {events.length > 0 || workout ? (
                <DayRibbon events={events} workout={workout} now={now} />
              ) : (
                <p className="text-muted">Nothing on your calendar today, and it’s a rest day.</p>
              )}
            </div>
            {clashes.length > 0 && workout && (
              <p role="status" className="mt-4 text-sm text-dawn">
                {clashes.join(" and ")} overlaps your {workout.session.toLowerCase()} session ({workout.start}–{workout.end}).
              </p>
            )}
          </Card>

          <Card
            size="hero"
            area="brief"
            title={tomorrowProse ? "Left for today" : "Brief"}
            meta={briefing && <span>written {fromYesterday ? "yesterday " : ""}{time(briefing.generatedAt)}</span>}
          >
            {briefing ? (
              <>
                <p className="mt-5 max-w-[62ch] font-serif text-[1.3rem] leading-[1.6] text-text/95 sm:text-[1.4rem]">{todayProse}</p>
                {actionEmails.length > 0 && (
                  <ul className="mt-8 space-y-2">
                    {actionEmails.map((e) => (
                      <li key={e.id} className="flex gap-3 rounded-[14px] bg-ink/50 px-4 py-3">
                        <Mail className="mt-0.5 size-4 shrink-0 text-dawn" strokeWidth={1.75} aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-[15px]">
                            <span className="text-muted">{e.from}</span> {e.subject}
                          </p>
                          <p className="mt-0.5 text-sm text-muted">{e.summary}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {briefing.skippedCount > 0 && !fromYesterday && (
                  <p className="mt-3 text-sm text-faint">{briefing.skippedCount} newsletters and notifications skipped.</p>
                )}
              </>
            ) : (
              <p className="mt-5 text-muted">Your brief arrives at 16:30: what’s left for today and what’s on tomorrow.</p>
            )}
          </Card>

          <Card title="Up next in Notion" meta={`${tasks.length} open`} area="tasks">
            <TaskList
              tasks={tasks.map((t) => {
                const due = relativeDue(t.due, now);
                return {
                  id: t.id,
                  title: t.title,
                  dueLabel: due,
                  dueSoon: due.includes("overdue") || due === "Today",
                  fromEmail: t.fromEmail,
                };
              })}
            />
          </Card>

          {habitsData && (
            <Card title="Habits" area="habits" href={habitsData.habits.length ? "/habits" : undefined} hrefLabel="History">
              <TodayHabits habits={habitsData.habits} today={habitsData.today} />
            </Card>
          )}

          {worth && (
            <Card size="tile" title={worth.label} area="worth" href="/finance/trends" hrefLabel="Trends">
              {worth.pct === null ? (
                <p className="mt-3 text-sm text-faint">No change to show yet</p>
              ) : (
                <>
                  <p
                    className={`mt-3 text-xl font-semibold tabular-nums tracking-tight sm:text-2xl ${worth.pct >= 0 ? "text-gain" : "text-loss"}`}
                  >
                    {worth.pct >= 0 ? "+" : "−"}
                    {Math.abs(worth.pct * 100).toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
                  </p>
                  <p className="text-sm text-faint">{worth.since}</p>
                </>
              )}
              <Sparkline values={worth.history} className="mt-3 h-8 w-full" />
            </Card>
          )}

          <Card size="tile" title="Training" area="train" href="/health" hrefLabel="Schedule">
            {trained ? (
              <>
                <Check className="mt-3 size-4 text-gain" strokeWidth={2.5} aria-hidden="true" />
                <p className="mt-1.5 text-lg font-semibold leading-tight tracking-tight sm:text-xl">Done</p>
                <p className="text-sm text-muted">{trained.title}</p>
                <p className="mt-2 text-sm tabular-nums text-faint">
                  {[duration(trained.start_time, trained.end_time), trained.volume_kg > 0 ? kg(trained.volume_kg) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </>
            ) : workout ? (
              <>
                <Dumbbell className="mt-3 size-4 text-gain" strokeWidth={2} aria-hidden="true" />
                <p className="mt-1.5 text-lg font-semibold leading-tight tracking-tight sm:text-xl">{workout.session} day</p>
                <p className="text-sm tabular-nums text-muted">
                  {workout.start}–{workout.end}
                </p>
                <p className="mt-2 text-sm text-faint">{workout.focus}</p>
              </>
            ) : (
              <>
                <p className="mt-3 text-lg font-semibold tracking-tight sm:text-xl">Rest day</p>
                {next && (
                  <p className="text-sm text-muted">
                    Next: {next.session} on {next.day} at {next.start}
                  </p>
                )}
              </>
            )}
          </Card>

          {hasTomorrow && (
            <Card title="Tomorrow" area="tomorrow">
              {tomorrowProse && (
                <p className="mt-4 max-w-[62ch] font-serif text-[1.15rem] leading-[1.6] text-text/90">{tomorrowProse}</p>
              )}
              {tomorrowEvents.length > 0 && (
                <ul className="mt-5 divide-y divide-line border-t border-line">
                  {tomorrowEvents.map((e) => (
                    <li key={e.id} className="flex items-baseline gap-4 py-2.5">
                      <span className="w-24 shrink-0 tabular-nums text-sm text-muted">
                        {time(e.start)}–{time(e.end)}
                      </span>
                      <span className="min-w-0 text-[15px]">
                        {e.title}
                        {e.location && <span className="text-faint"> · {e.location}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </Bento>
      </div>
      {training?.connected && !training.isSample && <HevySync />}
    </>
  );
}

/** The next training session after today. */
function nextSession(now: Date) {
  const plan = weekPlan();
  const i = WEEKDAYS.indexOf(weekdayOf(now));
  for (let k = 1; k <= 7; k++) {
    const p = plan[(i + k) % 7];
    if (p.workout) {
      const day = k === 1 ? "tomorrow" : p.day[0].toUpperCase() + p.day.slice(1);
      return { day, session: p.workout.session.toLowerCase(), start: p.workout.start };
    }
  }
  return null;
}

/**
 * Net worth for the Today tile, from the same numbers as Finance → Trends.
 * Only the change this month in % (Houssem, 2026-12-06): the amount itself
 * stays on the Finance pages.
 */
function netWorthGlance(t: Awaited<ReturnType<typeof getTrends>> | null) {
  if (!t || !t.worth.length) return null;
  const points = t.worth.map((w) => ({ date: w.date, value: w.investments + (t.bankKnown ? w.bank : 0) }));
  const latest = points.at(-1)!;
  const month = latest.date.slice(0, 7);
  // The last value before this month started: last month's closing number.
  const base = points.filter((p) => p.date < `${month}-01`).at(-1) ?? null;
  const pct = base && base.value !== 0 ? (latest.value - base.value) / Math.abs(base.value) : null;
  const thisMonth = month === amsterdamYmd(new Date()).slice(0, 7);
  return {
    label: t.bankKnown ? "Net worth" : "Investments",
    pct,
    since: thisMonth
      ? "this month"
      : `in ${new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`))}`,
    history: points.map((p) => p.value),
  };
}
