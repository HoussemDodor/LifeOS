"use client";

import { useState, useTransition } from "react";
import { Check, Plus, X } from "lucide-react";
import { approveGoal, setMeasureCheck, updateGoal } from "./actions";
import type { GoalView, MeasureView } from "./types";

/** One lead measure with its tick for this week or month. */
export function MeasureRow({ m, disabled }: { m: MeasureView; disabled: boolean }) {
  const [done, setDone] = useState(m.done);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const canTick = m.tickable && !disabled;

  const toggle = () => {
    const next = !done;
    setDone(next);
    setError(null);
    start(async () => {
      const r = await setMeasureCheck(m.id, m.period, next);
      if (!r.ok) {
        setDone(!next);
        setError(r.error);
      }
    });
  };

  const mark = (
    <span
      className={`grid size-6 shrink-0 place-items-center rounded-full border transition-colors ${
        done ? "border-gain bg-gain text-ink" : "border-line text-transparent"
      } ${m.auto && !done ? "border-dashed" : ""}`}
      aria-hidden="true"
    >
      <Check className="size-3.5" strokeWidth={3} />
    </span>
  );

  const label = (
    <span className="min-w-0">
      <span className={`block text-[15px] ${done ? "text-text" : "text-text/90"}`}>{m.name}</span>
      <span className="block text-xs text-faint">
        {m.cadence === "month" ? "This month" : "This week"}
        {m.detail ? `: ${m.detail}` : ""}
      </span>
    </span>
  );

  return (
    <li className="py-2.5">
      {canTick ? (
        <button
          type="button"
          aria-pressed={done}
          disabled={pending}
          onClick={toggle}
          className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-md px-2 py-0.5 text-left hover:bg-ink/40 focus-visible:outline-2 focus-visible:outline-dawn"
        >
          {mark}
          {label}
        </button>
      ) : (
        <div className="flex items-start gap-3">
          {mark}
          {label}
          <span className="sr-only">{done ? "done" : "not done yet"}</span>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1 pl-9 text-sm text-loss">
          {error}
        </p>
      )}
    </li>
  );
}

const field =
  "mt-1 w-full rounded-md border border-line bg-ink/60 px-3 py-2 text-[15px] outline-none placeholder:text-faint focus-visible:outline-2 focus-visible:outline-dawn";

/** Approve and edit, for a draft (approve + edit) or an active goal (edit). */
export function GoalActions({ goal, cycleLabel }: { goal: GoalView; cycleLabel: string }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [form, setForm] = useState(() => ({
    title: goal.title,
    why: goal.why,
    evidence: goal.evidence,
    cycleTarget: goal.cycleTarget ?? "",
    measures: goal.measures.map((m) => ({ id: m.id as string | null, name: m.name, auto: m.source !== "manual" })),
  }));
  const set = (k: "title" | "why" | "evidence" | "cycleTarget") => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const approve = () =>
    start(async () => {
      setError(null);
      const r = await approveGoal(goal.id);
      if (!r.ok) setError(r.error);
    });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const r = await updateGoal({ id: goal.id, ...form, measures: form.measures.map(({ id, name }) => ({ id, name })) });
      if (r.ok) setEditing(false);
      else setError(r.error);
    });
  };

  if (!editing) {
    return (
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {goal.status === "draft" && (
          <button
            type="button"
            onClick={approve}
            disabled={pending}
            className="rounded-md bg-dawn px-4 py-2 text-sm font-medium text-ink hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dawn"
          >
            {pending ? "Approving…" : "Approve goal"}
          </button>
        )}
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="rounded-md border border-line px-4 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-dawn"
        >
          Edit
        </button>
        {error && (
          <p role="alert" className="w-full text-sm text-loss">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={save} className="mt-5 space-y-4 border-t border-line pt-5">
      <label className="block text-sm text-muted">
        Goal
        <input value={form.title} onChange={set("title")} maxLength={120} required className={field} />
      </label>
      <label className="block text-sm text-muted">
        Why it matters
        <textarea value={form.why} onChange={set("why")} maxLength={1000} rows={3} className={`${field} resize-y`} />
      </label>
      <label className="block text-sm text-muted">
        How you’ll know
        <input value={form.evidence} onChange={set("evidence")} maxLength={500} className={field} />
      </label>
      <label className="block text-sm text-muted">
        {cycleLabel} target
        <input value={form.cycleTarget} onChange={set("cycleTarget")} maxLength={200} className={field} />
      </label>
      <fieldset>
        <legend className="text-sm text-muted">Lead measures</legend>
        <ul className="mt-1 space-y-2">
          {form.measures.map((m, i) => (
            <li key={m.id ?? `new-${i}`} className="flex items-center gap-2">
              <input
                aria-label={`Lead measure ${i + 1}`}
                value={m.name}
                maxLength={120}
                onChange={(e) =>
                  setForm((f) => ({ ...f, measures: f.measures.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) }))
                }
                className={`${field} mt-0`}
              />
              <button
                type="button"
                aria-label={`Remove ${m.name || "measure"}`}
                onClick={() => setForm((f) => ({ ...f, measures: f.measures.filter((_, j) => j !== i) }))}
                className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-dawn"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        {form.measures.length < 6 && (
          <button
            type="button"
            onClick={() => setForm((f) => ({ ...f, measures: [...f.measures, { id: null, name: "", auto: false }] }))}
            className="mt-2 flex items-center gap-1.5 rounded text-sm text-dawn hover:underline focus-visible:outline-2 focus-visible:outline-dawn"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add a weekly measure
          </button>
        )}
        <p className="mt-2 text-xs text-faint">New measures are weekly and you tick them yourself. Renaming one that LifeOS fills in keeps it automatic.</p>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-loss">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-dawn px-4 py-2 text-sm font-medium text-ink hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dawn"
        >
          {pending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="rounded-md border border-line px-4 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-dawn"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
