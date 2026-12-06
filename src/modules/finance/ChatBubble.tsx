"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { History, MessageCircle, Plus, X } from "lucide-react";
import { AGENT_NAMES, CoachChat, type ChatAgentId } from "./CoachChat";
import type { ChatMessageView, ChatSummary } from "./coach-chat";

const OPEN_EVENT = "lifeos:open-chat";
const FINANCE: ChatAgentId[] = ["coach", "analyst"];

/** Which agent fits the page you're on: goals → goal coach, investments → analyst, other finance → coach. */
const agentFor = (path: string): ChatAgentId =>
  path.startsWith("/goals")
    ? "goals"
    : path.startsWith("/finance/portfolio") ||
        path.startsWith("/finance/analyst")
      ? "analyst"
      : "coach";

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Amsterdam",
  }).format(new Date(iso));

/** A button anywhere on a page with the bubble that opens the chat bubble with one agent. */
export function OpenChat({
  agent,
  label,
}: {
  agent: ChatAgentId;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={() =>
        window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { agent } }))
      }
      className="rounded hover:text-text focus-visible:outline-2 focus-visible:outline-dawn"
    >
      {label}
    </button>
  );
}

/**
 * The chat bubble on the Finance and Goals pages (bottom right, above the
 * phone tab bar). Finance has two agents (coach, analyst) you can switch
 * between; Goals has the goal coach only. On a phone the chat takes the
 * whole screen.
 */
export function ChatBubble({
  disabledReason,
  agents = FINANCE,
}: {
  disabledReason: string | null;
  agents?: ChatAgentId[];
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  // Closing slides the panel away first (see .chat-panel in globals.css), then unmounts it.
  const [closing, setClosing] = useState(false);
  const close = useCallback(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setClosing(true);
    window.setTimeout(
      () => {
        setOpen(false);
        setClosing(false);
        requestAnimationFrame(() => buttonRef.current?.focus());
      },
      reduce ? 0 : 250,
    );
  }, []);
  const [agent, setAgent] = useState<ChatAgentId>(() => agentFor(path));
  const [view, setView] = useState<"chat" | "list">("chat");
  // The chat you're in, per agent, so switching back finds it again.
  const [chatIds, setChatIds] = useState<Record<ChatAgentId, string | null>>({
    coach: null,
    analyst: null,
    goals: null,
  });
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mount, setMount] = useState(0); // remounts the chat after loading another one
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const chatId = chatIds[agent];

  // While closed, follow the page: Portfolio and Analyst open the analyst.
  useEffect(() => {
    if (!open) setAgent(agentFor(path));
  }, [path, open]);

  const loadChat = useCallback(async (a: ChatAgentId, id: string | null) => {
    setError(null);
    setView("chat");
    if (!id) {
      setMessages([]);
      setMount((n) => n + 1);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/coach/chats?agent=${a}&chat=${id}`, {
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? "Couldn’t open that chat.");
      setMessages(body.messages);
    } catch (e) {
      setMessages([]);
      setError(e instanceof Error ? e.message : "Couldn’t open that chat.");
    }
    setLoading(false);
    setMount((n) => n + 1);
  }, []);

  const loadList = useCallback(async (a: ChatAgentId) => {
    setChats(null);
    setError(null);
    try {
      const res = await fetch(`/api/coach/chats?agent=${a}`, {
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? "Couldn’t load your chats.");
      setChats(body.chats);
    } catch (e) {
      setChats([]);
      setError(e instanceof Error ? e.message : "Couldn’t load your chats.");
    }
  }, []);

  const switchAgent = (a: ChatAgentId) => {
    if (a === agent) return;
    setAgent(a);
    if (view === "list") void loadList(a);
    else void loadChat(a, chatIds[a]);
  };

  // "Ask the coach" buttons on a page open the bubble on that agent.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const a = (e as CustomEvent<{ agent?: ChatAgentId }>).detail?.agent;
      setOpen(true);
      if (a && a !== agent) {
        setAgent(a);
        void loadChat(a, chatIds[a]);
      }
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [agent, chatIds, loadChat]);

  // Focus into the panel on open; Escape closes and returns focus to the bubble.
  useEffect(() => {
    if (!open) return;
    panelRef.current
      ?.querySelector<HTMLElement>("textarea:not([disabled]), button")
      ?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // The analyst's own chat page already is a chat.
  if (path.startsWith("/finance/analyst/chat")) return null;

  const name = AGENT_NAMES[agent];
  const iconButton =
    "grid size-9 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-dawn";

  return (
    <>
      {!open && (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Ask the ${name.toLowerCase()}`}
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 z-40 flex items-center gap-2 rounded-full bg-dawn py-3 pl-3.5 pr-4 text-sm font-medium text-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dawn md:bottom-8 md:right-8"
        >
          <MessageCircle className="size-5" aria-hidden="true" />
          <span className="hidden sm:inline">Ask the {name.toLowerCase()}</span>
        </button>
      )}

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={`Chat with the ${name.toLowerCase()}`}
          data-closing={closing || undefined}
          className="chat-panel fixed inset-0 z-50 flex flex-col bg-surface md:inset-auto md:bottom-8 md:right-8 md:h-[min(42rem,calc(100dvh-4rem))] md:w-[26rem] md:rounded-xl md:border md:border-line"
        >
          <header className="flex items-center gap-2 border-b border-line px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] md:pt-2.5">
            {agents.length === 1 ? (
              <p className="px-1 text-sm font-medium">{name}</p>
            ) : (
              <div
                role="group"
                aria-label="Agent"
                className="flex rounded-lg border border-line p-0.5"
              >
                {agents.map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={a === agent}
                    onClick={() => switchAgent(a)}
                    className={`rounded-md px-3 py-1 text-sm focus-visible:outline-2 focus-visible:outline-dawn ${
                      a === agent
                        ? "bg-surface-2 text-text"
                        : "text-muted hover:text-text"
                    }`}
                  >
                    {AGENT_NAMES[a]}
                  </button>
                ))}
              </div>
            )}
            <div className="ml-auto flex items-center">
              <button
                type="button"
                aria-label="Earlier chats"
                aria-pressed={view === "list"}
                onClick={() => {
                  if (view === "list") return setView("chat");
                  setView("list");
                  void loadList(agent);
                }}
                className={`${iconButton} ${view === "list" ? "bg-surface-2 text-text" : ""}`}
              >
                <History className="size-[18px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="New chat"
                onClick={() => {
                  setChatIds((c) => ({ ...c, [agent]: null }));
                  void loadChat(agent, null);
                }}
                className={iconButton}
              >
                <Plus className="size-[18px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Close chat"
                onClick={close}
                className={iconButton}
              >
                <X className="size-[18px]" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4">
            {error && (
              <p role="alert" className="mb-4 text-sm text-loss">
                {error}
              </p>
            )}
            {view === "list" ? (
              chats === null ? (
                <p className="text-sm text-muted">Loading chats…</p>
              ) : chats.length ? (
                <ul className="divide-y divide-line pb-4">
                  {chats.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        aria-current={c.id === chatId ? "true" : undefined}
                        onClick={() => {
                          setChatIds((ids) => ({ ...ids, [agent]: c.id }));
                          void loadChat(agent, c.id);
                        }}
                        className="-mx-2 block w-[calc(100%+1rem)] rounded-md px-2 py-2.5 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-dawn"
                      >
                        <span
                          className={`line-clamp-2 text-[15px] ${c.id === chatId ? "text-dawn" : ""}`}
                        >
                          {c.title}
                        </span>
                        <span className="text-xs text-faint">
                          {day(c.updatedAt)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-faint">
                  No chats with the {name.toLowerCase()} yet.
                </p>
              )
            ) : loading ? (
              <p className="text-sm text-muted">Opening chat…</p>
            ) : (
              <CoachChat
                key={`${agent}-${mount}`}
                agent={agent}
                chatId={chatId}
                initial={messages}
                disabledReason={disabledReason}
                embedded
                onChatId={(id) => setChatIds((c) => ({ ...c, [agent]: id }))}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}
