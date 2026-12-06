import { SectionTabs } from "@/components/SectionTabs";
import { hasDatabase } from "@/lib/supabase";
import { hasAnthropic } from "@/modules/finance/coach";
import { FinanceChat } from "@/modules/finance/FinanceChat";

export default function GoalsLayout({ children }: { children: React.ReactNode }) {
  const disabledReason = !hasDatabase()
    ? "Sample mode: connect Supabase to chat."
    : !hasAnthropic()
      ? "Add the Anthropic API key first (see Finance → Spending)."
      : null;
  return (
    <>
      <SectionTabs moduleId="goals" />
      {children}
      <FinanceChat disabledReason={disabledReason} agents={["goals"]} />
    </>
  );
}
