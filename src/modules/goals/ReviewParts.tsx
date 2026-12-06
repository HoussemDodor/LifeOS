"use client";

import { useId, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { decidePriorities, setPriorityDone, startReview } from "./review-actions";
import type { PriorityView } from "./review";

const primary =
  "rounded-md bg-dawn px-4 py-2 text-sm font-medium text-ink hover:opacity-90 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dawn";
const quiet =
  "rounded-md border border-line px-4 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dawn";

/** Run the review by hand (the Sunday 19:00 run does it on its own). */
export function RunReview({ disabled, label, note }: { disabled: boolean; label: string; note: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await startReview();
            if (!r.ok) setError(r.error);
          })
        }
        className={quiet}
      >
        {pending ? "Starting…" : label}
      </button>
      <span className="text-sm text-faint">{note}</span>
      {error && (
        <p role="status" className="w-full text-sm text-loss">
          {error}
        </p>
      )}
    </div>
  );
}

/** Next week's proposed priorities: keep, reword or drop each, then accept. */
export function DecidePriorities({ items }: { items: PriorityView[] }) {
  const base = useId();
  const [rows, setRows] = useState(items.map((p) => ({ id: p.id, text: p.text, why: p.why, keep: true })));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const r = await decidePriorities(rows.map(({ id, text, keep }) => ({ id, text, keep })));
          if (!r.ok) setError(r.error);
        });
      }}
    >
      <ol className="mt-3 divide-y divide-line">
        {rows.map((r, i) => (
          <li key={r.id} className="py-3">
            <div className="flex items-start gap-3">
              <span className="mt-2 w-4 shrink-0 text-sm tabular-nums text-faint">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <label htmlFor={`${base}-${i}`} className="sr-only">
                  Priority {i + 1}
                </label>
                <input
                  id={`${base}-${i}`}
                  value={r.text}
                  maxLength={200}
                  disabled={!r.keep}
                  onChange={(e) => set(i, { text: e.target.value })}
                  className="w-full rounded-md border border-line bg-transparent px-3 py-2 text-[15px] focus-visible:outline-2 focus-visible:outline-dawn disabled:text-faint disabled:line-through"
                />
                {r.why && <p className="mt-1.5 text-sm text-muted">{r.why}</p>}
              </div>
              <button
                type="button"
                aria-pressed={!r.keep}
                aria-label={r.keep ? `Drop priority ${i + 1}` : `Keep priority ${i + 1}`}
                onClick={() => set(i, { keep: !r.keep })}
                className="mt-1 shrink-0 rounded-md px-2 py-1.5 text-sm text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-dawn"
              >
                {r.keep ? "Drop" : "Keep"}
              </button>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Saving…" : "Accept priorities"}
        </button>
        <span className="text-sm text-faint">Change the wording if it doesn’t fit your week.</span>
      </div>
      {error && (
        <p role="status" className="mt-2 text-sm text-loss">
          {error}
        </p>
      )}
    </form>
  );
}

/** This week's accepted priorities, to tick off. */
export function PriorityList({ items }: { items: PriorityView[] }) {
  return (
    <ul className="mt-3 divide-y divide-line">
      {items.map((p) => (
        <PriorityRow key={p.id} p={p} />
      ))}
    </ul>
  );
}

function PriorityRow({ p }: { p: PriorityView }) {
  const [done, setDone] = useState(p.done);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toggle = () => {
    const next = !done;
    setDone(next);
    setError(null);
    start(async () => {
      const r = await setPriorityDone(p.id, next);
      if (!r.ok) {
        setDone(!next);
        setError(r.error);
      }
    });
  };
  return (
    <li className="py-2.5">
      <button
        type="button"
        aria-pressed={done}
        disabled={pending}
        onClick={toggle}
        className="-mx-1.5 flex w-[calc(100%+0.75rem)] items-start gap-3 rounded-md px-1.5 py-0.5 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-dawn"
      >
        <span
          className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border transition-colors ${
            done ? "border-gain bg-gain text-ink" : "border-line text-transparent"
          }`}
          aria-hidden="true"
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
        <span className="min-w-0">
          <span className={`block text-[15px] ${done ? "text-muted" : "text-text/90"}`}>{p.text}</span>
          {p.why && <span className="block text-xs text-faint">{p.why}</span>}
        </span>
      </button>
      {error && (
        <p role="status" className="mt-1 text-sm text-loss">
          {error}
        </p>
      )}
    </li>
  );
}
