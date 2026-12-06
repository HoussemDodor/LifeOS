"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { eur } from "@/lib/format";
import { createPage, hasNotion, NOTION_TAG } from "@/lib/notion";
import { isSignedIn } from "@/lib/require-session";
import { db, hasDatabase } from "@/lib/supabase";
import { amsterdamYmd } from "./facts";
import { nextPayday } from "./report-actions";

type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Add one task (title + due date) to the Notion Tasks list. Returns the page id or an error for the screen. */
async function notionTask(title: string, due: string): Promise<{ id: string } | { error: string }> {
  try {
    const page = await createPage(process.env.NOTION_TASKS_DS!, {
      Task: { title: [{ text: { content: title } }] },
      "Due Date": { date: { start: due } },
    });
    revalidateTag(NOTION_TAG);
    return { id: page.id };
  } catch (err) {
    const msg = String(err);
    console.error("notionTask failed:", msg);
    if (/returned 403/.test(msg)) {
      return { error: "Notion refused. Give the LifeOS integration “Insert content” access (notion.so/profile/integrations)." };
    }
    return { error: "Couldn’t reach Notion. Try again in a moment." };
  }
}

const refresh = () => {
  revalidatePath("/finance/spending");
  revalidatePath("/finance/analyst");
};

/** Turn an action from a report into a Notion task. Adds it at most once. */
export async function addActionTask(actionId: string): Promise<Result> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase()) return { ok: true }; // example report: nothing to add
  if (!UUID.test(actionId)) return { ok: false, error: "That isn’t possible." };
  if (!hasNotion()) return { ok: false, error: "Notion isn’t connected." };

  // Claim it first (added_at set only if still empty), so a double tap can't add two tasks.
  const { data: claimed } = await db()
    .from("finance_actions")
    .update({ added_at: new Date().toISOString() })
    .eq("id", actionId)
    .is("added_at", null)
    .select("id,title,due");
  const a = claimed?.[0];
  if (!a) return { ok: true }; // already added (or being added)

  const res = await notionTask(a.title, a.due);
  if ("error" in res) {
    await db().from("finance_actions").update({ added_at: null }).eq("id", actionId);
    return { ok: false, error: res.error };
  }
  await db().from("finance_actions").update({ notion_page_id: res.id }).eq("id", actionId);
  refresh();
  return { ok: true };
}

/** "Move € X to savings" on the next payday, for the active savings target. Once per payday. */
export async function addSavingsTask(targetId: string): Promise<Result> {
  if (!(await isSignedIn())) return { ok: false, error: "Sign in again." };
  if (!hasDatabase()) return { ok: true };
  if (!UUID.test(targetId)) return { ok: false, error: "That isn’t possible." };
  if (!hasNotion()) return { ok: false, error: "Notion isn’t connected." };

  const { data: t } = await db().from("finance_targets").select("id,monthly_savings,status").eq("id", targetId).single();
  if (!t || t.status !== "active") return { ok: false, error: "That target isn’t active any more." };
  const due = nextPayday(amsterdamYmd(new Date()));
  const amount = Number(t.monthly_savings);
  const title = `Move ${eur(amount, { maximumFractionDigits: Number.isInteger(amount) ? 0 : 2, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 })} to savings`;

  // One row per target and payday (unique index); then claim it like any action, so a double tap adds one task.
  await db()
    .from("finance_actions")
    .upsert(
      { source: "target", target_id: targetId, title, why: "Your monthly savings target.", kind: "money", due },
      { onConflict: "target_id,due", ignoreDuplicates: true },
    );
  const { data: claimed } = await db()
    .from("finance_actions")
    .update({ added_at: new Date().toISOString() })
    .eq("target_id", targetId)
    .eq("due", due)
    .is("added_at", null)
    .select("id");
  const rowId = claimed?.[0]?.id;
  if (!rowId) return { ok: true }; // already added (or being added)

  const res = await notionTask(title, due);
  if ("error" in res) {
    await db().from("finance_actions").update({ added_at: null }).eq("id", rowId);
    return { ok: false, error: res.error };
  }
  await db().from("finance_actions").update({ notion_page_id: res.id }).eq("id", rowId);
  refresh();
  return { ok: true };
}
