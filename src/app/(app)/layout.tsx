import { KeyboardFix } from "@/components/KeyboardFix";
import { Sidebar } from "@/components/Sidebar";
import { featureLabel, getAiUsageMonth } from "@/lib/ai-usage";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // The AI tracker must never take the app down: on any error the sidebar just leaves it out.
  const usage = await getAiUsageMonth().catch(() => null);
  const ai = usage && {
    costUsd: usage.costUsd,
    capUsd: usage.capUsd,
    calls: usage.calls,
    tokens: usage.tokens,
    breakdown: usage.byFeature.map((b) => ({ label: featureLabel(b.feature), costUsd: b.costUsd, calls: b.calls })),
  };
  return (
    // Phone: a fixed app frame (header, scrolling content, tab bar) so the tab bar never
    // drifts with iOS Safari's bounce or toolbar. Desktop: the window scrolls, sidebar sticks.
    <div className="flex h-dvh flex-col md:h-auto md:min-h-dvh md:flex-row">
      <KeyboardFix />
      <Sidebar ai={ai} />
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-24 pt-6 sm:px-8 md:overflow-visible md:px-12 md:py-12">
        <div className="fade-children mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
