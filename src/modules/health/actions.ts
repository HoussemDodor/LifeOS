"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { NOTION_TAG } from "@/lib/notion";
import { isSignedIn } from "@/lib/require-session";
import { db, hasDatabase } from "@/lib/supabase";
import { createAppleHealthToken } from "./apple";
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

export type TokenActionResult = { ok: true; token: string } | { ok: false; error: string };

/** Make the token the Apple Health Shortcut sends. Shown once; an older token stops working. */
export async function createAppleHealthTokenAction(): Promise<TokenActionResult> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase()) return { ok: false, error: "Sample mode: connect Supabase first." };
  try {
    const token = await createAppleHealthToken();
    revalidatePath("/health");
    return { ok: true, token };
  } catch (err) {
    console.error("createAppleHealthToken:", err);
    return { ok: false, error: "Couldn’t make a token. Try again." };
  }
}

export type SimpleResult = { ok: true } | { ok: false; error: string };

/** The daily calorie target from MyFitnessPal; the weekly budget is 7 times this. */
export async function setCalorieTarget(kcal: number): Promise<SimpleResult> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase()) return { ok: true };
  if (typeof kcal !== "number" || !Number.isInteger(kcal) || kcal < 1000 || kcal > 6000) {
    return { ok: false, error: "Use a daily target between 1.000 and 6.000 kcal." };
  }
  const { error } = await db().from("goal_measures").update({ amount: kcal }).eq("source", "calories").is("archived_at", null);
  if (error) return { ok: false, error: "Couldn’t save. Try again." };
  revalidatePath("/health");
  revalidatePath("/goals");
  return { ok: true };
}
