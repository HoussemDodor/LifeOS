"use client";

import { useEffect, useRef, useState } from "react";

/** Charts for the Trends tab. Plain SVG, measured to the container so text never stretches. */

const eur = (n: number) =>
  new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
const short = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1000 ? `${(a / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 })}k` : Math.round(a).toString();
  return `${n < 0 ? "−" : ""}€ ${s}`;
};
const monthShort = (ymd: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(`${ymd.slice(0, 7)}-01T00:00:00Z`));
const dayMonth = (ymd: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Measure now too: a resize observer may not report until the page is visible.
    setW(Math.floor(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Round axis steps: 1, 2, 2.5 or 5 × 10^n, about `count` of them. */
function ticks(min: number, max: number, count = 4): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 0.001; v += step) out.push(Math.round(v));
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + step);
  return out;
}

function Tooltip({ x, width, children }: { x: number; width: number; children: React.ReactNode }) {
  const left = Math.min(Math.max(x - 90, 0), Math.max(0, width - 180));
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-0 z-10 w-[180px] rounded-md border border-line bg-surface-2 px-3 py-2 text-xs shadow-lg"
      style={{ left }}
    >
      {children}
    </div>
  );
}

function Row({ swatch, label, value, strong }: { swatch?: string; label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <span className="flex items-center gap-1.5 text-muted">
        {swatch && <span className="size-2 rounded-sm" style={{ background: swatch }} aria-hidden="true" />}
        {label}
      </span>
      <span className={`tabular-nums ${strong ? "text-text font-medium" : "text-text"}`}>{value}</span>
    </div>
  );
}

const PAD = { top: 16, right: 16, bottom: 26, left: 48 };

export interface WorthPointProps {
  date: string;
  bank: number;
  investments: number;
  basis: "put-in" | "real";
}

/** Net worth as two stacked areas: investments at the bottom, bank on top. */
export function WorthChart({ points, showBank = true }: { points: WorthPointProps[]; showBank?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const height = 240;
  if (points.length < 2) return <p className="mt-4 text-sm text-faint">Not enough history yet.</p>;

  const t = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const t0 = t(points[0].date);
  const t1 = t(points.at(-1)!.date);
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const totals = points.map((p) => p.bank + p.investments);
  const lo = Math.min(0, ...points.map((p) => Math.min(p.bank, p.investments)));
  const ys = ticks(lo, Math.max(...totals));
  const yMin = ys[0];
  const yMax = ys.at(-1)!;
  const x = (d: string) => PAD.left + ((t(d) - t0) / (t1 - t0 || 1)) * innerW;
  const y = (v: number) => PAD.top + innerH - ((v - yMin) / (yMax - yMin || 1)) * innerH;

  const line = (f: (p: WorthPointProps) => number) => points.map((p, i) => `${i ? "L" : "M"}${x(p.date)},${y(f(p))}`).join("");
  const area = (top: (p: WorthPointProps) => number, base: (p: WorthPointProps) => number) =>
    `${line(top)}${[...points].reverse().map((p) => `L${x(p.date)},${y(base(p))}`).join("")}Z`;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left + PAD.left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i;
    });
    setHover(best);
  };
  const h = hover === null ? null : points[hover];
  const monthTicks = points.filter((p, i) => i === 0 || p.date.slice(0, 7) !== points[i - 1].date.slice(0, 7));
  const everyOther = innerW < 420;

  return (
    <div ref={ref} className="relative mt-4">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Net worth over time: investments and bank, stacked">
          {ys.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={v === 0 ? 1.5 : 1} />
              <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="money-svg fill-faint text-[11px] tabular-nums">
                {short(v)}
              </text>
            </g>
          ))}
          {monthTicks.map((p, i) =>
            everyOther && i % 2 ? null : (
              <text
                key={p.date}
                x={x(p.date)}
                y={height - 6}
                textAnchor={i === 0 ? "start" : x(p.date) > width - PAD.right - 14 ? "end" : "middle"}
                className="fill-faint text-[11px]"
              >
                {monthShort(p.date)}
              </text>
            ),
          )}
          <path d={area((p) => p.investments, () => 0)} fill="var(--viz-1)" fillOpacity={0.35} />
          {showBank && <path d={area((p) => p.investments + p.bank, (p) => p.investments)} fill="var(--viz-3)" fillOpacity={0.3} />}
          <path d={line((p) => p.investments)} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeLinejoin="round" />
          {showBank && <path d={line((p) => p.investments + p.bank)} fill="none" stroke="var(--viz-3)" strokeWidth={2} strokeLinejoin="round" />}
          {points.map((p) =>
            p.basis === "real" ? (
              <circle key={p.date} cx={x(p.date)} cy={y(p.investments)} r={4} fill="var(--viz-1)" stroke="var(--ink)" strokeWidth={2} />
            ) : null,
          )}
          {h && (
            <g aria-hidden="true">
              <line x1={x(h.date)} x2={x(h.date)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--muted)" strokeWidth={1} strokeDasharray="3 3" />
              {showBank && <circle cx={x(h.date)} cy={y(h.investments + h.bank)} r={4.5} fill="var(--viz-3)" stroke="var(--ink)" strokeWidth={2} />}
              <circle cx={x(h.date)} cy={y(h.investments)} r={4.5} fill="var(--viz-1)" stroke="var(--ink)" strokeWidth={2} />
            </g>
          )}
          <rect
            x={PAD.left}
            y={0}
            width={innerW}
            height={height - PAD.bottom}
            fill="transparent"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
      )}
      {h && hover !== null && (
        <Tooltip x={x(h.date)} width={width}>
          <p className="mb-1 text-faint">{dayMonth(h.date)}</p>
          {showBank && <Row swatch="var(--viz-3)" label="Bank" value={eur(h.bank)} />}
          <Row swatch="var(--viz-1)" label={h.basis === "real" ? "Investments" : "Invested (put in)"} value={eur(h.investments)} />
          {showBank && (
            <div className="mt-1 border-t border-line pt-1">
              <Row label="Net worth" value={eur(h.bank + h.investments)} strong />
            </div>
          )}
        </Tooltip>
      )}
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        {showBank && (
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-viz-3" aria-hidden="true" /> Bank
          </li>
        )}
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-viz-1" aria-hidden="true" /> Investments
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-viz-1" aria-hidden="true" /> Real portfolio value (other months: money put in)
        </li>
      </ul>
    </div>
  );
}

export interface SavedMonthProps {
  month: string;
  spent: number;
  received: number;
  saved: number;
  complete: boolean;
}

/** Saved per month: bars up (saved) or down (spent more than came in), with the target as a line. */
export function SavedChart({ months, target }: { months: SavedMonthProps[]; target: number | null }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const height = 220;
  if (!months.length) return null;

  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const vals = months.map((m) => m.saved);
  const ys = ticks(Math.min(0, ...vals), Math.max(0, target ?? 0, ...vals));
  const yMin = ys[0];
  const yMax = ys.at(-1)!;
  const y = (v: number) => PAD.top + innerH - ((v - yMin) / (yMax - yMin || 1)) * innerH;
  const slot = innerW / months.length;
  const barW = Math.max(6, Math.min(36, slot - 6));
  const cx = (i: number) => PAD.left + slot * i + slot / 2;
  const h = hover === null ? null : months[hover];
  const everyOther = slot < 34;

  return (
    <div ref={ref} className="relative mt-4">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Money saved per month, against your target">
          <defs>
            <pattern id="so-far" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--ink)" strokeWidth="2.5" />
            </pattern>
          </defs>
          {ys.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={v === 0 ? 1.5 : 1} />
              <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="money-svg fill-faint text-[11px] tabular-nums">
                {short(v)}
              </text>
            </g>
          ))}
          {months.map((m, i) => {
            const top = y(Math.max(0, m.saved));
            const hgt = Math.max(1, Math.abs(y(m.saved) - y(0)));
            const fill = m.saved >= 0 ? "var(--gain)" : "var(--loss)";
            const r = Math.min(4, barW / 2, hgt);
            const x0 = cx(i) - barW / 2;
            // Rounded at the data end only; square on the zero line.
            const d =
              m.saved >= 0
                ? `M${x0},${top + hgt}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + barW - r}Q${x0 + barW},${top} ${x0 + barW},${top + r}V${top + hgt}Z`
                : `M${x0},${top}V${top + hgt - r}Q${x0},${top + hgt} ${x0 + r},${top + hgt}H${x0 + barW - r}Q${x0 + barW},${top + hgt} ${x0 + barW},${top + hgt - r}V${top}Z`;
            return (
              <g key={m.month} opacity={hover === null || hover === i ? 1 : 0.55}>
                <path d={d} fill={fill} />
                {!m.complete && <path d={d} fill="url(#so-far)" />}
                {(!everyOther || i % 2 === 0 || i === months.length - 1) && (
                  <text x={cx(i)} y={height - 6} textAnchor="middle" className="fill-faint text-[11px]">
                    {monthShort(m.month)}
                  </text>
                )}
              </g>
            );
          })}
          {target !== null && (
            <g>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(target)}
                y2={y(target)}
                stroke="var(--dawn)"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              <text x={width - PAD.right} y={y(target) - 6} textAnchor="end" className="money-svg fill-muted text-[11px]">
                Target {eur(target)}
              </text>
            </g>
          )}
          {months.map((m, i) => (
            <rect
              key={m.month}
              x={PAD.left + slot * i}
              y={0}
              width={slot}
              height={height - PAD.bottom}
              fill="transparent"
              onPointerEnter={() => setHover(i)}
              onPointerDown={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            />
          ))}
        </svg>
      )}
      {h && hover !== null && (
        <Tooltip x={cx(hover)} width={width}>
          <p className="mb-1 text-faint">
            {new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${h.month}-01T00:00:00Z`))}
            {!h.complete && " (so far)"}
          </p>
          <Row label="Came in" value={eur(h.received)} />
          <Row label="Spent" value={eur(h.spent)} />
          <div className="mt-1 border-t border-line pt-1">
            <Row label="Saved" value={eur(h.saved)} strong />
          </div>
          {target !== null && (
            <p className={`mt-1 ${h.saved >= target ? "text-gain" : "text-faint"}`}>
              {h.saved >= target ? "Target hit" : `${eur(target - h.saved)} short of target`}
            </p>
          )}
        </Tooltip>
      )}
    </div>
  );
}

/** Tiny bars of one category over the months, the last complete month highlighted. */
export function MiniBars({ values, highlight }: { values: number[]; highlight: number }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-6 w-24 items-end gap-[2px]" aria-hidden="true">
      {values.map((v, i) => (
        <div
          key={i}
          className={`flex-1 rounded-t-[2px] ${i === highlight ? "bg-muted" : "bg-line"}`}
          style={{ height: `${Math.max(v > 0 ? 8 : 0, (v / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}
