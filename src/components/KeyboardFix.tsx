"use client";

import { useEffect } from "react";

/**
 * iOS fix (reported 2026-12-11): on the phone the app is a fixed frame (header,
 * scrolling content, tab bar). Focusing a field makes iOS scroll the whole page
 * up to keep it above the keyboard, and after the keyboard closes it often
 * leaves the page shifted, so the tab bar no longer sits at the bottom.
 * When the keyboard goes away, put the page back. Phone layout only: on
 * desktop the window itself scrolls and must be left alone.
 */
export function KeyboardFix() {
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 767px)");
    const vv = window.visualViewport;
    let timers: number[] = [];

    const isField = (el: Element | null) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable);
    // The keyboard counts as open while the visible area is clearly shorter than the layout.
    const keyboardOpen = () => (vv ? vv.height < document.documentElement.clientHeight * 0.85 : true);
    const reset = () => {
      if (!phone.matches) return;
      if (isField(document.activeElement) && keyboardOpen()) return; // still typing
      // iOS can leave the shift in the visual viewport while scrollY already reads 0, so check both.
      if (window.scrollY !== 0 || window.scrollX !== 0 || (vv && vv.offsetTop !== 0)) window.scrollTo(0, 0);
    };
    // Wait a beat: focus can move straight to the next field, and iOS animates the keyboard away.
    // Check again once the animation is surely over: on Today the journal card disappears after
    // saving, and iOS settles the page later than on the Journal page.
    const later = () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers = [150, 600].map((ms) => window.setTimeout(reset, ms));
    };

    document.addEventListener("focusout", later);
    vv?.addEventListener("resize", later);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      document.removeEventListener("focusout", later);
      vv?.removeEventListener("resize", later);
    };
  }, []);
  return null;
}
