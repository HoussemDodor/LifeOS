"use client";

import { useState, useTransition } from "react";
import { Check, Copy } from "lucide-react";
import { createAppleHealthTokenAction, setCalorieTarget } from "./actions";

const INGEST_URL = "https://houssem.dodor.nl/api/health/ingest";

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2">
      <p className="text-xs text-faint">{label}</p>
      <div className="mt-1 flex items-center gap-2 rounded-md border border-line bg-ink/60 py-1.5 pl-3 pr-1.5">
        <code className="min-w-0 flex-1 break-all text-[13px] text-text">{value}</code>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(value).catch(() => null);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-dawn"
        >
          {copied ? <Check className="size-4 text-gain" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

/** The steps to build the Shortcut. A real sequence, so it's numbered. */
function Steps({ token }: { token: string | null }) {
  const steps: React.ReactNode[] = [
    <>On your iPhone, open <b className="font-medium text-text">Shortcuts</b>, tap <b className="font-medium text-text">+</b> and name the shortcut <b className="font-medium text-text">LifeOS Health</b>.</>,
    <>Add <b className="font-medium text-text">Find Health Samples</b>: type <i>Steps</i>, add the filter <i>Start Date is Today</i>. Then add <b className="font-medium text-text">Calculate Statistics</b> (Sum) and <b className="font-medium text-text">Set Variable</b> <i>Steps</i>.</>,
    <>Do the same for type <i>Dietary Energy</i> (the calories MyFitnessPal writes): Find Health Samples, Calculate Statistics (Sum), Set Variable <i>Calories</i>.</>,
    <>Add <b className="font-medium text-text">Find Health Samples</b>: type <i>Weight</i>, <b className="font-medium text-text">no date filter</b>, sort by <i>Start Date, Latest First</i>, limit 1 (your latest weigh-in, whatever day). Then <b className="font-medium text-text">Get Details of Health Samples</b> (Value), Set Variable <i>Weight</i>.</>,
    <>On the same samples: <b className="font-medium text-text">Get Details of Health Samples</b> (Start Date), then <b className="font-medium text-text">Format Date</b> (Custom, <i>yyyy-MM-dd</i>), Set Variable <i>Weighed</i>.</>,
    <>Add <b className="font-medium text-text">Get Contents of URL</b> with the address below. Method <i>POST</i>; add a header <i>Authorization</i> with the value below; request body <i>JSON</i> with three <i>Number</i> fields: <i>steps</i> = Steps, <i>calories</i> = Calories, <i>weight</i> = Weight, and one <i>Text</i> field: <i>weight_date</i> = Weighed.</>,
    <>Run it once with the play button. The result lists what LifeOS received; your numbers appear in the card next to this one within a few seconds.</>,
    <>In the <b className="font-medium text-text">Automation</b> tab, add two personal automations that run <i>LifeOS Health</i>, each set to <i>Run Immediately</i>: <i>App: MyFitnessPal is Closed</i>, and <i>Time of Day: 21:30, Daily</i>.</>,
  ];
  return (
    <>
      <ol className="mt-4 space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="grid grid-cols-[1.5rem_1fr] gap-2 text-sm leading-relaxed text-muted">
            <span className="tabular-nums text-faint">{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <CopyField label="Address" value={INGEST_URL} />
      {token && <CopyField label="Authorization header value (shown once)" value={`Bearer ${token}`} />}
      <p className="mt-3 text-xs text-faint">
        Apple locks Health data while your phone is locked, which is why it runs when you close MyFitnessPal and at 21:30.
        Weight in kg and energy in kcal (Apple Health settings) keep the numbers right.
      </p>
    </>
  );
}

/** Connect Apple Health: make a token, then follow the Shortcut steps. */
export function AppleHealthSetup({ connected, lastSync }: { connected: boolean; lastSync: string | null }) {
  const [token, setToken] = useState<string | null>(null);
  const [open, setOpen] = useState(!connected);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const make = () =>
    start(async () => {
      setError(null);
      const r = await createAppleHealthTokenAction();
      if (r.ok) {
        setToken(r.token);
        setOpen(true);
      } else setError(r.error);
    });

  return (
    <div>
      <p className="mt-3 text-sm text-muted">
        {connected
          ? lastSync
            ? `Connected. Last data ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" }).format(new Date(lastSync))}.`
            : "Token made, but nothing has come in yet. Run the shortcut once."
          : "Steps, weight and calories come in through a free shortcut on your iPhone. It takes about ten minutes, once."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {(!connected || token === null) && (
          <button
            type="button"
            onClick={make}
            disabled={pending}
            className={`rounded-md px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dawn disabled:opacity-50 ${
              connected ? "border border-line text-muted hover:bg-surface-2 hover:text-text" : "bg-dawn text-ink hover:opacity-90"
            }`}
          >
            {pending ? "Making…" : connected ? "New token" : "Make a token"}
          </button>
        )}
        {connected && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="rounded-md border border-line px-4 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-dawn"
          >
            {open ? "Hide the steps" : "Show the steps"}
          </button>
        )}
      </div>
      {connected && !token && <p className="mt-2 text-xs text-faint">A new token replaces the old one; update it in the shortcut too.</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm text-loss">
          {error}
        </p>
      )}
      {open && <Steps token={token} />}
    </div>
  );
}

/** Daily calorie target from MyFitnessPal. */
export function CalorieTarget({ current }: { current: number | null }) {
  const [value, setValue] = useState(current ? String(current) : "");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await setCalorieTarget(Number(value.replace(/\D/g, "")));
          setMsg(r.ok ? "Saved." : r.error);
        });
      }}
    >
      <label className="text-sm text-muted">
        Daily calorie target (as in MyFitnessPal)
        <span className="mt-1 flex items-center gap-2">
          <input
            inputMode="numeric"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setMsg(null);
            }}
            placeholder="e.g. 2400"
            className="w-28 rounded-md border border-line bg-ink/60 px-3 py-2 text-[15px] tabular-nums outline-none placeholder:text-faint focus-visible:outline-2 focus-visible:outline-dawn"
          />
          <span className="text-faint">kcal</span>
        </span>
      </label>
      <button
        type="submit"
        disabled={pending || !value}
        className="rounded-md border border-line px-4 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-dawn"
      >
        {pending ? "Saving…" : "Save"}
      </button>
      {msg && (
        <p role="status" className="w-full text-sm text-muted">
          {msg}
        </p>
      )}
    </form>
  );
}
