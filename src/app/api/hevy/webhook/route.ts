import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { after, NextResponse, type NextRequest } from "next/server";
import { NOTION_TAG } from "@/lib/notion";
import { syncHevy } from "@/modules/health/hevy";

/**
 * Hevy calls this when Houssem saves a workout. It is outside the login gate
 * (see middleware), so it checks its own secret: HEVY_WEBHOOK_SECRET, sent as
 * the Authorization header ("Bearer <secret>" or just "<secret>"). The body is
 * not trusted or needed: the call only starts a normal sync against the Hevy API.
 */
export const maxDuration = 60;

function authorized(req: NextRequest): boolean {
  const secret = process.env.HEVY_WEBHOOK_SECRET;
  if (!secret || secret.length < 24) return false;
  const header = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Hevy wants a 200 within 5 seconds: answer first, sync afterwards.
  after(async () => {
    const r = await syncHevy({ force: true });
    if (r.ticked) revalidateTag(NOTION_TAG);
    if (r.changed || r.ticked) {
      revalidatePath("/");
      revalidatePath("/health");
    }
  });
  return NextResponse.json({ ok: true });
}
