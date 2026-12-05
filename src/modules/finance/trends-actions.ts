"use server";

import { revalidatePath } from "next/cache";
import { isSignedIn } from "@/lib/require-session";
import { db, hasDatabase } from "@/lib/supabase";

export interface BalanceResult {
  ok: boolean;
  message: string;
}

/** "1.976,55", "1976,55", "€ 1976.55" and "-12,50" all work. */
function parseEuro(raw: string): number | null {
  let s = raw.replace(/[€\s]/g, "").replace(/^−/, "-");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Number(s);
}

/**
 * Set an ING account's balance by hand, for exports without the balance column.
 * LifeOS works out every other day from the transactions around that date.
 */
export async function setBankBalance(_: BalanceResult | null, form: FormData): Promise<BalanceResult> {
  if (!(await isSignedIn())) return { ok: false, message: "Sign in again first." };
  if (!hasDatabase()) return { ok: false, message: "No database connected." };

  const accountId = String(form.get("account") ?? "");
  const amount = parseEuro(String(form.get("amount") ?? ""));
  const date = String(form.get("date") ?? "");
  if (amount === null) return { ok: false, message: "That amount isn’t a number. Type it like 1.976,55." };
  if (Math.abs(amount) > 10_000_000) return { ok: false, message: "That amount looks too big. Check it and try again." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { ok: false, message: "Pick a date." };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(new Date());
  if (date > today) return { ok: false, message: "The date can’t be in the future." };

  const { data: account } = await db().from("finance_accounts").select("id,provider").eq("id", accountId).maybeSingle();
  if (!account || account.provider !== "ing") return { ok: false, message: "Pick one of your ING accounts." };

  const { error } = await db()
    .from("finance_accounts")
    .update({ balance: amount, balance_as_of: date })
    .eq("id", accountId);
  if (error) return { ok: false, message: `Couldn’t save it: ${error.message}` };

  revalidatePath("/finance");
  revalidatePath("/finance/trends");
  return { ok: true, message: "Saved. Your bank balance is now part of your net worth." };
}
