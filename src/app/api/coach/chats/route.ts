import { isSignedIn } from "@/lib/require-session";
import { ANALYST_SAMPLE_CHATS, ANALYST_SAMPLE_MESSAGES } from "@/modules/finance/analyst-chat";
import { getChatMessages, listChats } from "@/modules/finance/coach-chat";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * For the chat bubble (Finance and Goals pages): ?agent=coach|analyst|goals lists that agent's chats;
 * add &chat=<id> to get one chat's messages.
 */
export async function GET(req: Request) {
  // The middleware already requires a session; check again like every action does.
  if (!(await isSignedIn())) return Response.json({ error: "Sign in again." }, { status: 401 });
  const url = new URL(req.url);
  const param = url.searchParams.get("agent");
  const agent = param === "analyst" || param === "goals" ? param : "coach";
  const chats = agent === "analyst" ? await listChats("analyst", ANALYST_SAMPLE_CHATS) : agent === "goals" ? await listChats("goals", []) : await listChats("coach");
  const chat = url.searchParams.get("chat");
  if (!chat) return Response.json({ chats }, { headers: { "Cache-Control": "no-store" } });
  if (!UUID.test(chat) || !chats.some((c) => c.id === chat)) return Response.json({ error: "Chat not found." }, { status: 404 });
  const messages =
    agent === "analyst" ? await getChatMessages(chat, ANALYST_SAMPLE_MESSAGES) : agent === "goals" ? await getChatMessages(chat, {}) : await getChatMessages(chat);
  return Response.json({ messages }, { headers: { "Cache-Control": "no-store" } });
}
