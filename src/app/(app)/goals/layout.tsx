import { SectionTabs } from "@/components/SectionTabs";
import { hasDatabase } from "@/lib/supabase";
import { hasAnthropic } from "@/modules/finance/coach";
import { ChatBubble } from "@/modules/finance/ChatBubble";

export default function GoalsLayout({ children }: { children: React.ReactNode }) {
  const disabledReason = !hasDatabase()
    ? "Sample mode: connect Supabase to chat."
    : !hasAnthropic()
      ? "Add the Anthropic API key first (see Finance → Spending)."
      : null;
  return (
    <>
      <SectionTabs moduleId="goals" />
      <div className="fade-children">{children}</div>
      <ChatBubble disabledReason={disabledReason} agents={["goals"]} />
    </>
  );
}
