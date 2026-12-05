"use server";

import { pushToAll, vapidKeys } from "@/lib/push";
import { isSignedIn } from "@/lib/require-session";
import { db, hasDatabase } from "@/lib/supabase";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export async function getPushKey(): Promise<R<{ key: string }>> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase()) return { ok: false, error: "Sample mode: connect Supabase first." };
  try {
    return { ok: true, key: (await vapidKeys()).publicKey };
  } catch (err) {
    console.error("vapidKeys:", err);
    return { ok: false, error: "Couldn’t set up notifications. Try again." };
  }
}

interface SubscriptionJSON {
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
}

/** Only Apple, Google and Mozilla push services are accepted as endpoints. */
const PUSH_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//i;

export async function saveSubscription(sub: SubscriptionJSON, userAgent: string): Promise<R> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase()) return { ok: false, error: "Sample mode: connect Supabase first." };
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (typeof endpoint !== "string" || !PUSH_HOSTS.test(endpoint) || endpoint.length > 1000 || typeof p256dh !== "string" || typeof auth !== "string" || p256dh.length > 200 || auth.length > 100) {
    return { ok: false, error: "This browser’s push service isn’t supported." };
  }
  const { error } = await db()
    .from("push_subscriptions")
    .upsert({ endpoint, p256dh, auth, user_agent: String(userAgent).slice(0, 300), fail_count: 0 }, { onConflict: "endpoint" });
  if (error) return { ok: false, error: "Couldn’t save. Try again." };
  return { ok: true };
}

export async function removeSubscription(endpoint: string): Promise<R> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase() || typeof endpoint !== "string") return { ok: true };
  await db().from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: true };
}

export async function sendTestNotification(): Promise<R<{ sent: number }>> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  try {
    const r = await pushToAll({ title: "LifeOS", body: "Notifications work. See you at 21:30.", url: "/goals/journal", tag: "test" });
    if (!r.devices) return { ok: false, error: "No device is subscribed yet." };
    return r.sent ? { ok: true, sent: r.sent } : { ok: false, error: "Sending failed. Turn notifications off and on again." };
  } catch (err) {
    console.error("test push:", err);
    return { ok: false, error: "Sending failed. Try again." };
  }
}
