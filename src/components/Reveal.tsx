"use client";

import { useEffect, useState } from "react";

/**
 * A section that opens and closes with height + fade (see .reveal in globals.css)
 * instead of snapping. Children stay mounted until the close has played.
 */
export function Reveal({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [settled, setSettled] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const t = window.setTimeout(() => setSettled(true), 250);
      return () => window.clearTimeout(t);
    }
    setSettled(false);
    const t = window.setTimeout(() => setMounted(false), 250);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!open && !mounted) return null;
  return (
    <div className="reveal" data-open={open || undefined} data-settled={(open && settled) || undefined}>
      <div>{children}</div>
    </div>
  );
}
