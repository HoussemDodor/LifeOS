"use client";

import { useEffect, useState, useTransition } from "react";
import { getPushKey, removeSubscription, saveSubscription, sendTestNotification } from "./notify-actions";

type State = "checking" | "unsupported" | "not-installed" | "denied" | "off" | "on";

const toBytes = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Turn push notifications on for this device: the 21:30 journal reminder and the spiral alarm. */
export function NotificationsCard() {
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState(isIOS() && !standalone() ? "not-installed" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  const turnOn = () =>
    start(async () => {
      setMsg(null);
      // Ask first, straight from the tap (iOS only allows it from a user gesture).
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const key = await getPushKey();
      if (!key.ok) return setMsg(key.error);
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key.key) }));
        const r = await saveSubscription(sub.toJSON(), navigator.userAgent);
        if (!r.ok) return setMsg(r.error);
        setState("on");
        setMsg("On. Try a test notification.");
      } catch (err) {
        console.error(err);
        setMsg("Couldn’t turn notifications on. Try again.");
      }
    });

  const turnOff = () =>
    start(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removeSubscription(sub.endpoint);
        await sub.unsubscribe().catch(() => null);
      }
      setState("off");
      setMsg("Off for this device.");
    });

  const test = () =>
    start(async () => {
      const r = await sendTestNotification();
      setMsg(r.ok ? "Sent. It should arrive in a few seconds." : r.error);
    });

  const btn = "rounded-md px-4 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dawn disabled:opacity-50";
  return (
    <div>
      <p className="mt-3 max-w-[62ch] text-muted">
        A reminder at 21:30 when tonight’s journal isn’t written yet, and a nudge in the morning when the last two days
        look like a slide: two or more of missed training, food over budget or not logged, no journal, low mood, very few
        steps.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {state === "checking" && <p className="text-sm text-faint">Checking this device…</p>}
        {state === "not-installed" && (
          <p className="text-sm text-muted">Open LifeOS from its icon on your home screen to turn notifications on. Safari tabs can’t get them.</p>
        )}
        {state === "unsupported" && <p className="text-sm text-muted">This browser can’t receive notifications. Use LifeOS from your iPhone home screen.</p>}
        {state === "denied" && (
          <p className="text-sm text-muted">
            Notifications are blocked for LifeOS. Turn them on in iPhone Settings → Notifications → LifeOS, then come back here.
          </p>
        )}
        {state === "off" && (
          <button type="button" onClick={turnOn} disabled={pending} className={`${btn} bg-dawn font-medium text-ink hover:opacity-90`}>
            {pending ? "Turning on…" : "Turn on notifications"}
          </button>
        )}
        {state === "on" && (
          <>
            <button type="button" onClick={test} disabled={pending} className={`${btn} border border-line text-muted hover:bg-surface-2 hover:text-text`}>
              Send a test
            </button>
            <button type="button" onClick={turnOff} disabled={pending} className={`${btn} text-muted hover:text-text`}>
              Turn off on this device
            </button>
          </>
        )}
      </div>
      {msg && (
        <p role="status" className="mt-2 text-sm text-muted">
          {msg}
        </p>
      )}
    </div>
  );
}
