"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { addActionTask, addSavingsTask } from "./task-actions";

export interface ActionRow {
  id: string;
  title: string;
  why: string | null;
  dueLabel: string;
  added: boolean;
}

const addBtn =
  "shrink-0 rounded-md border border-dawn/60 px-3 py-1.5 text-sm text-dawn hover:bg-surface-2 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-dawn";

function Added({ label = "Added" }: { label?: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted">
      <Check className="tick-in size-4 text-dawn" aria-hidden="true" />
      {label}
    </span>
  );
}

/** One report's actions, each with its own "Add to my tasks" button. Nothing is added without a tap. */
export function ActionList({ actions }: { actions: ActionRow[] }) {
  return (
    <ul className="divide-y divide-line">
      {actions.map((a) => (
        <ActionItem key={a.id} action={a} />
      ))}
    </ul>
  );
}

function ActionItem({ action: a }: { action: ActionRow }) {
  const [added, setAdded] = useState(a.added);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-[15px]">{a.title}</p>
          <p className="mt-0.5 text-xs text-faint">
            {a.dueLabel}
            {a.why && ` · ${a.why}`}
          </p>
        </div>
        {added ? (
          <Added />
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await addActionTask(a.id);
                if (res.ok) setAdded(true);
                else setError(res.error);
              })
            }
            className={addBtn}
          >
            {pending ? "Adding…" : "Add to my tasks"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-loss">
          {error}
        </p>
      )}
    </li>
  );
}

/** Under the active savings target: a task to move the money on the next payday. */
export function SavingsTask({ targetId, label, dueLabel, added: wasAdded }: { targetId: string; label: string; dueLabel: string; added: boolean }) {
  const [added, setAdded] = useState(wasAdded);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-muted">
          {label}, payday {dueLabel}
        </p>
        {added ? (
          <Added label="In your tasks" />
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await addSavingsTask(targetId);
                if (res.ok) setAdded(true);
                else setError(res.error);
              })
            }
            className={addBtn}
          >
            {pending ? "Adding…" : "Add to my tasks"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-loss">
          {error}
        </p>
      )}
    </div>
  );
}
