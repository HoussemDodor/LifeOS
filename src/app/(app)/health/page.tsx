import { Check, Dumbbell, X } from "lucide-react";
import { Bento, Card, row } from "@/components/Card";
import { duration, kg, shortDay } from "@/lib/format";
import { amsterdamYmd } from "@/modules/habits/streak";
import { getTraining } from "@/modules/health/data";
import type { WorkoutRow } from "@/modules/health/hevy";
import { HevySync } from "@/modules/health/HevySync";
import { getCalorieTarget, getHealthDays } from "@/modules/health/apple";
import { AppleHealthSetup, CalorieTarget } from "@/modules/health/AppleHealthSetup";
import { caloriesWeek, stepsWeek, weightTrend } from "@/modules/health/body";
import { addDays } from "@/modules/habits/streak";
import { weekdayOf, weekPlan } from "@/modules/health/schedule";
import { mondayOf, plannedPerWeek, sessionsIn, weeksOnPlan, weekStatus, type WeekDay } from "@/modules/health/training";

export const dynamic = "force-dynamic";

const label = (d: string) => d[0].toUpperCase() + d.slice(1);

export default async function HealthPage() {
  const now = new Date();
  const today = weekdayOf(now);
  const plan = weekPlan();
  const sessions = plannedPerWeek();
  const todayIdx = plan.findIndex((p) => p.day === today);
  const next = [...plan.slice(todayIdx + 1), ...plan.slice(0, todayIdx + 1)].find((p) => p.workout);
  const todays = plan[todayIdx].workout;

  const [training, apple, calorieTarget] = await Promise.all([
    getTraining(now).catch((err) => (console.error(err), null)),
    getHealthDays(addDays(amsterdamYmd(now), -21)).catch((err) => (console.error(err), null)),
    getCalorieTarget().catch(() => ({ hasMeasure: false, kcal: null })),
  ]);
  const logged = training?.workouts ?? [];
  const todayYmd = amsterdamYmd(now);
  const week = weekStatus(logged, todayYmd);
  const doneToday = week.find((d) => d.day === today)?.logged[0];
  const thisWeek = sessionsIn(logged, mondayOf(todayYmd));
  const streak = weeksOnPlan(logged, todayYmd);
  const connected = !!training?.connected;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Health & training</h1>
      <p className="mt-2 text-muted">
        {doneToday
          ? `Trained today: ${doneToday.title.toLowerCase()}.`
          : todays
            ? `Today is ${todays.session.toLowerCase()} day, ${todays.start}–${todays.end}.`
            : `Rest day. Next up: ${next?.workout?.session.toLowerCase()} on ${label(next?.day ?? "")}.`}{" "}
        {connected ? `${thisWeek} of ${sessions} sessions done this week.` : `${sessions} sessions a week.`}
      </p>
      {training?.isSample && (
        <p className="mt-4 inline-block rounded-md border border-line px-2.5 py-1 text-xs text-muted">
          Showing sample workouts. Your own appear once the Hevy key is set.
        </p>
      )}

      <div className="mt-8">
        <Bento
          phone={[["today", "today"], ["streak", "streak"], ["week", "week"], ["body", "body"], ["apple", "apple"], ["recent", "recent"]]}
          desktop={[row(["today", 5], ["week", 7]), row(["streak", 5], ["week", 7]), row(["body", 7], ["apple", 5]), row(["recent", 12])]}
        >
          <Card size="hero" title="Today" area="today">
            {doneToday ? (
              <>
                <Check className="mt-4 size-5 text-gain" strokeWidth={2.25} aria-hidden="true" />
                <p className="mt-2 text-3xl font-semibold tracking-tight">Done</p>
                <p className="mt-1 text-muted">
                  {doneToday.title}
                  <WorkoutFacts w={doneToday} />
                </p>
                <p className="mt-3 text-sm text-faint">{topLifts(doneToday)}</p>
              </>
            ) : todays ? (
              <>
                <Dumbbell className="mt-4 size-5 text-gain" strokeWidth={2} aria-hidden="true" />
                <p className="mt-2 text-3xl font-semibold tracking-tight">{todays.session} day</p>
                <p className="mt-1 tabular-nums text-muted">
                  {todays.start}–{todays.end}
                </p>
                <p className="mt-3 text-sm text-faint">{todays.focus}</p>
              </>
            ) : (
              <>
                <p className="mt-4 text-3xl font-semibold tracking-tight">Rest day</p>
                {next?.workout && (
                  <p className="mt-1 text-muted">
                    Next: {next.workout.session.toLowerCase()} on {label(next.day)}, {next.workout.start}
                  </p>
                )}
              </>
            )}
          </Card>

          <Card title="Your week" meta={connected ? `${thisWeek} of ${sessions} done` : `${sessions} sessions`} area="week">
            <ol className="mt-3 divide-y divide-line">
              {week.map((d) => (
                <WeekRow key={d.day} d={d} isToday={d.day === today} connected={connected} />
              ))}
            </ol>
          </Card>

          <Card size="tile" title="On plan" area="streak">
            {connected ? (
              <>
                <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight">
                  {streak} {streak === 1 ? "week" : "weeks"}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {streak ? "in a row with every session done" : "Finish every planned session this week to start a streak"}
                </p>
                <Dots done={thisWeek} target={sessions} />
              </>
            ) : (
              <p className="mt-2 text-sm text-faint">Your streak appears here once Hevy is connected.</p>
            )}
          </Card>

          <Card title="Body & food" area="body" meta={apple?.days.length ? "from Apple Health" : undefined}>
            <BodyFacts days={apple?.days ?? []} today={todayYmd} target={calorieTarget.kcal} />
            {calorieTarget.hasMeasure && <CalorieTarget current={calorieTarget.kcal} />}
          </Card>

          <Card title="Apple Health" area="apple">
            {apple ? (
              <AppleHealthSetup connected={apple.connected} lastSync={apple.lastSync} />
            ) : (
              <p className="mt-3 text-sm text-faint">Couldn’t load Apple Health. Try again in a moment.</p>
            )}
          </Card>

          <Card
            title="Recent workouts"
            area="recent"
            meta={training?.connected && !training.isSample ? <HevySync button /> : undefined}
          >
            {!training ? (
              <p className="mt-3 text-sm text-faint">Workouts couldn’t be loaded. Try again in a moment.</p>
            ) : !connected ? (
              <p className="mt-3 text-sm text-faint">Hevy isn’t connected yet. Once the API key is set, your workouts show up here.</p>
            ) : logged.length === 0 ? (
              <p className="mt-3 text-sm text-faint">
                {training.lastError ? `Hevy sync failed: ${training.lastError}` : "No workouts yet. Your next one shows up after you save it in Hevy."}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {logged.slice(0, 5).map((w) => (
                  <li key={w.id} className="grid gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[7rem_minmax(0,14rem)_minmax(0,1fr)] sm:items-baseline">
                    <span className="text-sm text-muted">{shortDay(w.day)}</span>
                    <span className="text-[15px]">
                      {w.title}
                      <span className="text-sm text-muted">
                        <WorkoutFacts w={w} />
                      </span>
                    </span>
                    <span className="min-w-0 truncate text-sm text-faint">{topLifts(w)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Bento>
      </div>
    </>
  );
}

function WeekRow({ d, isToday, connected }: { d: WeekDay<WorkoutRow>; isToday: boolean; connected: boolean }) {
  const w = d.logged[0];
  const icon =
    connected && (d.state === "done" || d.state === "extra") ? (
      <Check className="size-3.5 text-gain" strokeWidth={2.5} aria-hidden="true" />
    ) : connected && d.state === "missed" ? (
      <X className="size-3.5 text-loss" strokeWidth={2.5} aria-hidden="true" />
    ) : (
      <Dumbbell className={`size-3.5 ${isToday ? "text-gain" : "text-faint"}`} strokeWidth={2} aria-hidden="true" />
    );
  return (
    <li
      aria-current={isToday ? "date" : undefined}
      className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-x-6 gap-y-1 py-3.5 xl:grid-cols-[7rem_8rem_minmax(0,1fr)]"
    >
      <span className={`flex items-center gap-2 ${isToday ? "text-text" : "text-muted"}`}>
        {isToday && <span className="size-1.5 rounded-full bg-dawn" aria-hidden="true" />}
        {label(d.day)}
      </span>
      {d.planned || (connected && w) ? (
        <>
          <span className="flex items-center gap-1.5 text-[15px]">
            {icon}
            {d.planned?.session ?? "Extra"}
          </span>
          <span className="col-start-2 text-sm text-muted xl:col-start-3">
            {connected && w ? (
              <>
                <span className="text-gain">Done</span>
                <span className="text-faint">
                  {!d.planned && ` · ${w.title}`}
                  <WorkoutFacts w={w} />
                </span>
              </>
            ) : connected && d.state === "missed" ? (
              <span className="text-loss">Missed</span>
            ) : (
              d.planned && (
                <>
                  <span className="tabular-nums">
                    {d.planned.start}–{d.planned.end}
                  </span>
                  <span className="text-faint"> · {d.planned.focus}</span>
                </>
              )
            )}
          </span>
        </>
      ) : (
        <span className="text-[15px] text-faint">Rest</span>
      )}
    </li>
  );
}

/** " · 1 h 8 min · 9.840 kg" */
function WorkoutFacts({ w }: { w: WorkoutRow }) {
  const len = duration(w.start_time, w.end_time);
  return (
    <span className="tabular-nums">
      {len && <span className="whitespace-nowrap"> · {len}</span>}
      {w.volume_kg > 0 && <span className="whitespace-nowrap"> · {kg(w.volume_kg)}</span>}
    </span>
  );
}

/** "Bench Press 80 kg × 8, Squat 100 kg × 6" from the heaviest set of the first three exercises. */
function topLifts(w: WorkoutRow): string {
  return w.exercises
    .slice(0, 3)
    .map((e) => (e.best && e.best.weight_kg > 0 ? `${e.title.replace(/\s*\(.*\)$/, "")} ${kg(e.best.weight_kg)} × ${e.best.reps}` : e.title.replace(/\s*\(.*\)$/, "")))
    .join(", ");
}

function Dots({ done, target }: { done: number; target: number }) {
  return (
    <div className="mt-4 flex items-center gap-1.5" role="img" aria-label={`${done} of ${target} sessions done this week`}>
      {Array.from({ length: Math.max(target, done) }, (_, i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full ${i < done ? "bg-gain" : "bg-line"}`} />
      ))}
    </div>
  );
}

const nl = (n: number, d = 0) => n.toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d });

/** This week's steps and calorie budget, and the weight trend. */
function BodyFacts({ days, today, target }: { days: import("@/modules/health/body").BodyDay[]; today: string; target: number | null }) {
  if (!days.length) return <p className="mt-3 text-sm text-faint">Weight, steps and calories show up here once the Apple Health shortcut has run.</p>;
  const monday = mondayOf(today);
  const w = weightTrend(days, today);
  const s = stepsWeek(days, monday, today);
  const c = caloriesWeek(days, monday, today, target);
  const todayRow = days.find((d) => d.day === today);
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 xl:grid-cols-3">
      <div>
        <dt className="text-xs text-faint">Weight, 7-day average</dt>
        <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{w.average === null ? "–" : `${nl(w.average, 1)} kg`}</dd>
        {w.change !== null && (
          <dd className={`text-sm tabular-nums ${w.change <= 0 ? "text-gain" : "text-muted"}`}>
            {w.change <= 0 ? "−" : "+"}
            {nl(Math.abs(w.change), 1)} kg vs last week
          </dd>
        )}
      </div>
      <div>
        <dt className="text-xs text-faint">Steps this week</dt>
        <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{s.average === null ? "–" : nl(Math.round(s.average))}</dd>
        <dd className="text-sm text-muted">a day on average{todayRow?.steps ? `, ${nl(todayRow.steps)} today` : ""}</dd>
      </div>
      <div className="col-span-2 xl:col-span-1">
        <dt className="text-xs text-faint">Calories this week</dt>
        <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{c.logged ? nl(c.eaten) : "–"}</dd>
        <dd className={`text-sm tabular-nums ${c.budget !== null && c.eaten <= c.budget ? "text-gain" : "text-muted"}`}>
          {c.budget === null
            ? c.logged
              ? "Set your daily target below"
              : "Nothing logged yet"
            : c.eaten <= c.budget
              ? `${nl(c.budget - c.eaten)} kcal left of the budget`
              : `${nl(c.eaten - c.budget)} kcal over the budget so far`}
        </dd>
        {todayRow?.calories_kcal != null && (
          // Today so far, kept neutral: the weekly budget is the measure, never a daily pass/fail.
          <dd className="text-sm tabular-nums text-muted">
            {nl(todayRow.calories_kcal)} kcal today
            {target
              ? todayRow.calories_kcal <= target
                ? `, ${nl(target - todayRow.calories_kcal)} left of your ${nl(target)}`
                : `, ${nl(todayRow.calories_kcal - target)} over your ${nl(target)}`
              : ""}
          </dd>
        )}
      </div>
    </dl>
  );
}
