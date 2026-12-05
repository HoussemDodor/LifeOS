"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { syncHevyAction } from "./actions";

/**
 * Syncs Hevy in the background when a screen opens and refreshes the screen
 * if new workouts arrived. With `button`, also shows "Sync now".
 */
export function HevySync({ button = false }: { button?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (force: boolean) =>
    start(async () => {
      const r = await syncHevyAction(force);
      setError(r.error ?? null);
      if (r.changed) router.refresh();
    });

  useEffect(() => {
    run(false);
    // Once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!button) return null;
  return (
    <span className="inline-flex items-baseline gap-2">
      {error && <span className="text-loss" role="status">Sync failed</span>}
      <button
        type="button"
        onClick={() => run(true)}
        disabled={pending}
        className="rounded hover:text-text focus-visible:outline-2 focus-visible:outline-dawn disabled:opacity-60"
      >
        {pending ? "Syncing…" : "Sync now"}
      </button>
    </span>
  );
}
