"use client";

import { useId, useState, useTransition } from "react";
import { saveJournal } from "./actions";
import type { JournalEntry } from "./types";

const dayName = (ymd: string, today: string, i: number) =>
  i === 0 && ymd === today
    ? "Today"
    : i === 1
      ? "Yesterday"
      : new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));

const written = (e: JournalEntry) => e.mood !== null || e.energy !== null || !!(e.win || e.obstacle || e.note);

function Scale({ label, low, high, value, onChange }: { label: string; low: string; high: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <fieldset>
      <legend className="text-sm text-muted">{label}</legend>
      <div className="mt-1.5 flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            aria-label={`${label} ${n} of 5${n === 1 ? ` (${low})` : n === 5 ? ` (${high})` : ""}`}
            onClick={() => onChange(value === n ? null : n)}
            className={`grid h-10 min-w-10 flex-1 place-items-center rounded-md border text-[15px] tabular-nums focus-visible:outline-2 focus-visible:outline-dawn sm:flex-none sm:px-0 ${
              value === n ? "border-dawn bg-dawn text-ink" : "border-line text-muted hover:bg-surface-2 hover:text-text"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-faint sm:w-[13.5rem]">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </fieldset>
  );
}

const field =
  "mt-1 w-full resize-none rounded-md border border-line bg-ink/60 px-3 py-2 text-[15px] outline-none placeholder:text-faint focus-visible:outline-2 focus-visible:outline-dawn";

/**
 * The evening entry: mood and energy, a win, what got in the way, one free line.
 * Today and the two days before stay open, so a missed evening can be caught up.
 */
export function JournalForm({ open, today, startDay }: { open: JournalEntry[]; today: string; startDay?: string }) {
  const [entries, setEntries] = useState(open);
  const [day, setDay] = useState(startDay ?? open[0].day);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  const entry = entries.find((e) => e.day === day) ?? entries[0];
  const patch = (p: Partial<JournalEntry>) => {
    setStatus("idle");
    setEntries((es) => es.map((e) => (e.day === day ? { ...e, ...p } : e)));
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    // Close the phone keyboard before saving: on Today the card disappears once the entry is
    // saved, and if a field still has focus then, iOS can leave the page (and tab bar) shifted.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    start(async () => {
      const r = await saveJournal(entry);
      if (r.ok) {
        setStatus("saved");
        setError(null);
      } else {
        setStatus("error");
        setError(r.error);
      }
    });
  };

  return (
    <form onSubmit={save} className="mt-4">
      <div role="group" aria-label="Day" className="flex flex-wrap gap-1.5">
        {entries.map((e, i) => (
          <button
            key={e.day}
            type="button"
            aria-pressed={e.day === day}
            onClick={() => {
              setDay(e.day);
              setStatus("idle");
            }}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm focus-visible:outline-2 focus-visible:outline-dawn ${
              e.day === day ? "border-text/40 bg-surface-2 text-text" : "border-line text-muted hover:text-text"
            }`}
          >
            {dayName(e.day, today, i)}
            {written(e) && <span className="size-1.5 rounded-full bg-gain" aria-label="written" />}
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Scale label="Mood" low="Low" high="Great" value={entry.mood} onChange={(mood) => patch({ mood })} />
        <Scale label="Energy" low="Drained" high="Full" value={entry.energy} onChange={(energy) => patch({ energy })} />
      </div>

      <div className="mt-5 space-y-4">
        <label htmlFor={`${id}-win`} className="block text-sm text-muted">
          Win of the day
          <textarea id={`${id}-win`} rows={2} maxLength={500} value={entry.win} onChange={(e) => patch({ win: e.target.value })} className={field} />
        </label>
        <label htmlFor={`${id}-obstacle`} className="block text-sm text-muted">
          What got in the way
          <textarea
            id={`${id}-obstacle`}
            rows={2}
            maxLength={500}
            value={entry.obstacle}
            onChange={(e) => patch({ obstacle: e.target.value })}
            className={field}
          />
        </label>
        <label htmlFor={`${id}-note`} className="block text-sm text-muted">
          Anything else
          <textarea id={`${id}-note`} rows={2} maxLength={2000} value={entry.note} onChange={(e) => patch({ note: e.target.value })} className={field} />
        </label>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-dawn px-4 py-2 text-sm font-medium text-ink hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dawn"
        >
          {pending ? "Saving…" : "Save entry"}
        </button>
        <p role="status" className={`text-sm ${status === "error" ? "text-loss" : "text-muted"}`}>
          <span key={status}>{status === "saved" ? "Saved." : status === "error" ? error : ""}</span>
        </p>
      </div>
    </form>
  );
}
