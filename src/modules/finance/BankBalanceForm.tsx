"use client";

import { useActionState } from "react";
import { setBankBalance, type BalanceResult } from "./trends-actions";

/** Type an ING balance once; LifeOS works back (and forward) from the transactions. */
export function BankBalanceForm({ accounts, today }: { accounts: { id: string; name: string }[]; today: string }) {
  const [result, action, pending] = useActionState<BalanceResult | null, FormData>(setBankBalance, null);
  if (!accounts.length) return null;
  const field =
    "w-full rounded-md border border-line bg-surface px-3 py-2 text-[15px] tabular-nums text-text placeholder:text-faint focus-visible:outline-2 focus-visible:outline-dawn";

  return (
    <form action={action} className="mt-4 max-w-[62ch] rounded-md border border-line p-4">
      <p className="text-[15px]">Add your ING balance</p>
      <p className="mt-1 text-sm text-muted">
        Open the ING app and type the balance you see, with the date it’s for. LifeOS works out every other month from your
        transactions. Upload this month’s export too, so the days in between are known.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {accounts.length > 1 ? (
          <label className="block text-xs text-faint">
            Account
            <select name="account" className={`${field} mt-1`}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="text-xs text-faint">
            Account
            <p className="mt-1 truncate py-2 text-[15px] text-text">{accounts[0].name}</p>
            <input type="hidden" name="account" value={accounts[0].id} />
          </div>
        )}
        <label className="block text-xs text-faint">
          Balance
          <input name="amount" inputMode="decimal" required placeholder="1.976,55" autoComplete="off" className={`${field} mt-1`} />
        </label>
        <label className="block text-xs text-faint">
          On
          <input type="date" name="date" required defaultValue={today} max={today} className={`${field} mt-1`} />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-dawn px-4 py-2 text-sm font-medium text-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dawn disabled:opacity-40"
        >
          {pending ? "Saving…" : "Save balance"}
        </button>
        <p role="status" className={`text-sm ${result?.ok === false ? "text-loss" : "text-muted"}`}>
          {result?.message}
        </p>
      </div>
    </form>
  );
}
