import Link from "next/link";

/**
 * The LifeOS card: a raised surface for one thing. Size follows importance:
 * "hero" for the one card that leads a screen, "tile" for small glance cards.
 * No drop shadows; depth comes from the surface tone and a faint top light.
 */
export function Card({
  title,
  meta,
  href,
  hrefLabel,
  size = "base",
  area,
  className = "",
  children,
}: {
  title?: string;
  /** Small text on the right of the title, e.g. "4 open". */
  meta?: React.ReactNode;
  /** A link in the card's corner (e.g. to the full screen). */
  href?: string;
  hrefLabel?: string;
  size?: "hero" | "base" | "tile";
  /** grid-area name inside a <Bento>. */
  area?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const id = title ? `card-${title.toLowerCase().replace(/[^a-z]+/g, "-")}` : undefined;
  const shape =
    size === "hero" ? "rounded-[28px] p-6 sm:p-8" : size === "tile" ? "rounded-[18px] p-4 sm:p-5" : "rounded-[22px] p-5 sm:p-6";
  return (
    <section
      aria-labelledby={id}
      style={area ? { gridArea: area } : undefined}
      className={`card min-w-0 border border-line/70 bg-surface ${shape} ${className}`}
    >
      {(title || meta || href) && (
        <div className="flex items-baseline justify-between gap-3">
          {title && (
            <h2 id={id} className="text-sm text-muted">
              {title}
            </h2>
          )}
          <div className="flex items-baseline gap-3 text-xs text-faint">
            {meta}
            {href && (
              <Link href={href} className="rounded hover:text-text focus-visible:outline-2 focus-visible:outline-dawn">
                {hrefLabel ?? "Open"}
              </Link>
            )}
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * One grid row from [area, columns] pairs, e.g. row(["brief", 8], ["tasks", 4]).
 * Pairs with a falsy area are skipped, so optional cards drop out cleanly;
 * the last card widens to fill the row.
 */
export function row(...parts: [string | false | null | undefined, number][]): string[] {
  const kept = parts.filter((p): p is [string, number] => !!p[0]);
  if (!kept.length) return [];
  const out = kept.flatMap(([a, n]) => Array<string>(n).fill(a));
  const want = parts.reduce((s, [, n]) => s + n, 0);
  if (out.length < want) out.push(...Array<string>(want - out.length).fill(kept.at(-1)![0]));
  return out;
}

/** Drops rows that ended up empty. */
export const rows = (...r: string[][]) => r.filter((x) => x.length);

/**
 * A grid of cards in different sizes. Areas are given per breakpoint as rows of
 * names, so each screen can say exactly how its cards fit together:
 *   phone: 2 columns, desktop (lg): 12 columns.
 */
export function Bento({ phone, desktop, children }: { phone: string[][]; desktop: string[][]; children: React.ReactNode }) {
  const areas = (rows: string[][]) => rows.map((r) => `"${r.join(" ")}"`).join(" ");
  return (
    <div
      className="bento grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12"
      style={{ "--areas-phone": areas(phone), "--areas-desktop": areas(desktop) } as React.CSSProperties}
    >
      {children}
    </div>
  );
}
