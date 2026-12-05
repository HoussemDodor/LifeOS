import { SectionTabs } from "@/components/SectionTabs";

export default function GoalsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SectionTabs moduleId="goals" />
      {children}
    </>
  );
}
