"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { NOTION_TAG } from "@/lib/notion";
import { isSignedIn } from "@/lib/require-session";
import { syncHevy } from "./hevy";

export type SyncActionResult = { changed: boolean; error?: string };

/** Runs when Today or Health opens (at most every 5 minutes) and from "Sync now". */
export async function syncHevyAction(force = false): Promise<SyncActionResult> {
  if (!(await isSignedIn())) return { changed: false, error: "Sign in again to sync Hevy." };
  const r = await syncHevy({ force: force === true });
  if (r.ticked) revalidateTag(NOTION_TAG);
  if (r.changed || r.ticked) {
    revalidatePath("/");
    revalidatePath("/health");
  }
  return { changed: r.changed > 0 || r.ticked > 0, error: r.error };
}
