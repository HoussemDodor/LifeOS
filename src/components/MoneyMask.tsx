"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/**
 * Hide every € amount on the Finance pages until the eye is tapped (asked 2026-12-07).
 * The amounts are painted over with the CSS Custom Highlight API (see ::highlight(money)
 * in globals.css), so the page itself is never changed: no React or hydration trouble,
 * and amounts in report text, chat and tooltips are covered too. Percentages stay visible.
 * Hidden again whenever the app is opened fresh (sessionStorage).
 */
const KEY = "lifeos-show-money";
const EVENT = "lifeos-money";
// "€ 1.234,56", "−€ 74", "+€ 1.319", "€ -12,50", "€ 20k" (the space may be a no-break space).
const AMOUNT = /[−+-]?\s?€\s?[−-]?\d[\d.,]*(?:\s?(?:k|mln|bn|mld)\b)?/g;

const isShown = () => typeof document !== "undefined" && document.documentElement.dataset.money === "shown";
const supported = () => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

/** Wraps the Finance pages. Until it has painted over the amounts once, its content stays invisible. */
export function MoneyScope({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current!;
    if (sessionStorage.getItem(KEY) === "1") document.documentElement.dataset.money = "shown";

    const apply = () => {
      if (supported()) {
        if (isShown()) CSS.highlights.delete("money");
        else {
          const ranges: Range[] = [];
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const text = n.nodeValue ?? "";
            if (!text.includes("€")) continue;
            for (const m of text.matchAll(AMOUNT)) {
              const r = new Range();
              r.setStart(n, m.index!);
              r.setEnd(n, m.index! + m[0].length);
              ranges.push(r);
            }
          }
          CSS.highlights.set("money", new Highlight(...ranges));
        }
      }
      root.dataset.moneyReady = "";
    };

    apply();
    // New content (another tab, a chat answer, a refresh) is covered before it is painted.
    const observer = new MutationObserver(apply);
    observer.observe(root, { subtree: true, childList: true, characterData: true });
    window.addEventListener(EVENT, apply);
    return () => {
      observer.disconnect();
      window.removeEventListener(EVENT, apply);
      CSS.highlights?.delete("money");
    };
  }, []);
  return (
    <div ref={ref} data-money-scope="">
      {children}
    </div>
  );
}

/** The eye switch: shows or hides all amounts at once. */
export function MoneyEye() {
  const [shown, setShown] = useState(false);
  useEffect(() => setShown(isShown() || sessionStorage.getItem(KEY) === "1"), []);
  const toggle = () => {
    const next = !shown;
    document.documentElement.dataset.money = next ? "shown" : "hidden";
    sessionStorage.setItem(KEY, next ? "1" : "0");
    setShown(next);
    window.dispatchEvent(new Event(EVENT));
  };
  const Icon = shown ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={shown}
      className="flex min-h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-dawn"
    >
      <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">{shown ? "Hide amounts" : "Show amounts"}</span>
    </button>
  );
}
