import { MoneyEye, MoneyScope } from "@/components/MoneyMask";
import { SectionTabs } from "@/components/SectionTabs";
import { hasDatabase } from "@/lib/supabase";
import { hasAnthropic } from "@/modules/finance/coach";
import { ChatBubble } from "@/modules/finance/ChatBubble";

export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  const disabledReason = !hasDatabase()
    ? "Sample mode: connect Supabase to chat."
    : !hasAnthropic()
      ? "Add the Anthropic API key first (see Spending)."
      : null;
  return (
    <>
      <SectionTabs moduleId="finance" end={<MoneyEye />} />
      <MoneyScope>
        <div className="fade-children">{children}</div>
        <ChatBubble disabledReason={disabledReason} />
      </MoneyScope>
    </>
  );
}
