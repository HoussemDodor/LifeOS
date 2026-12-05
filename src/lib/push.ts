import "server-only";
import webpush from "web-push";
import { db, hasDatabase } from "@/lib/supabase";

/**
 * Web push to the LifeOS home-screen app (iOS 16.4+). The VAPID key pair is
 * made on first use and kept in Supabase (push_config), so no secret has to be
 * copied around. The private key never leaves the server.
 */

export interface PushMessage {
  title: string;
  body: string;
  /** Page to open on tap. */
  url: string;
  /** Same tag replaces an earlier notification instead of stacking. */
  tag?: string;
}

const SUBJECT = "https://houssem.dodor.nl";

export async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const sb = db();
  const { data } = await sb.from("push_config").select("public_key,private_key").eq("id", 1).maybeSingle();
  if (data) return { publicKey: data.public_key, privateKey: data.private_key };
  const keys = webpush.generateVAPIDKeys();
  // Two first visits at once: the second insert loses and reads the winner.
  await sb.from("push_config").upsert({ id: 1, public_key: keys.publicKey, private_key: keys.privateKey }, { onConflict: "id", ignoreDuplicates: true });
  const { data: again, error } = await sb.from("push_config").select("public_key,private_key").eq("id", 1).single();
  if (error) throw new Error(error.message);
  return { publicKey: again.public_key, privateKey: again.private_key };
}

/** Send to every subscribed device. Returns how many got it. Dead subscriptions are removed. */
export async function pushToAll(msg: PushMessage): Promise<{ sent: number; failed: number; devices: number }> {
  if (!hasDatabase()) return { sent: 0, failed: 0, devices: 0 };
  const sb = db();
  const { data: subs, error } = await sb.from("push_subscriptions").select("id,endpoint,p256dh,auth,fail_count");
  if (error) throw new Error(error.message);
  if (!subs?.length) return { sent: 0, failed: 0, devices: 0 };
  const { publicKey, privateKey } = await vapidKeys();
  const payload = JSON.stringify(msg);
  let sent = 0;
  let failed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          vapidDetails: { subject: SUBJECT, publicKey, privateKey },
          TTL: 6 * 3600,
          urgency: "normal",
        });
        sent++;
        await sb.from("push_subscriptions").update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq("id", s.id);
      } catch (err) {
        failed++;
        const status = (err as { statusCode?: number }).statusCode;
        // 404/410: the device unsubscribed or the app was removed. Other errors: give it a few more tries.
        if (status === 404 || status === 410 || s.fail_count >= 4) await sb.from("push_subscriptions").delete().eq("id", s.id);
        else await sb.from("push_subscriptions").update({ fail_count: s.fail_count + 1 }).eq("id", s.id);
        console.error("push failed:", status ?? err);
      }
    }),
  );
  return { sent, failed, devices: subs.length };
}
