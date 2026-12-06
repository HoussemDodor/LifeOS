import {
  CalendarDays,
  Flame,
  HeartPulse,
  Receipt,
  Sun,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/**
 * Every area of LifeOS is a module. To add one:
 *   1. create src/modules/<id>/ (types, data access, components)
 *   2. add a route at src/app/(app)/<id>/page.tsx
 *   3. register it below
 * The sidebar and the home screen read from this list, so nothing else changes.
 */
export type ModuleStatus = "live" | "planned";

export interface LifeModule {
  id: string;
  name: string;
  /** One word for the phone tab bar. */
  short: string;
  href: string;
  icon: LucideIcon;
  status: ModuleStatus;
  description: string;
  /** Pages inside the module, shown as tabs at the top of each of them. */
  sections?: { name: string; href: string }[];
}

export const modules: LifeModule[] = [
  { id: "today", name: "Today", short: "Today", href: "/", icon: Sun, status: "live", description: "Your day at a glance" },
  { id: "inbox", name: "Inbox & agenda", short: "Inbox", href: "/inbox", icon: CalendarDays, status: "live", description: "Outlook mail summaries and meetings" },
  { id: "finance", name: "Finance", short: "Finance", href: "/finance", icon: Wallet, status: "live",
    description: "ING and DEGIRO",
    sections: [
      { name: "Overview", href: "/finance" },
      { name: "Trends", href: "/finance/trends" },
      { name: "Spending", href: "/finance/spending" },
      { name: "Portfolio", href: "/finance/portfolio" },
      { name: "Analyst", href: "/finance/analyst" },
    ],
  },
  { id: "health", name: "Health & training", short: "Health", href: "/health", icon: HeartPulse, status: "live", description: "Gym schedule and Hevy workouts; Apple Health later" },
  { id: "habits", name: "Habits", short: "Habits", href: "/habits", icon: Flame, status: "live", description: "Daily habits and streaks" },
  { id: "goals", name: "Goals & journal", short: "Goals", href: "/goals", icon: Target, status: "live", description: "Yearly goals in 12-week cycles, and an evening journal",
    sections: [
      { name: "Goals", href: "/goals" },
      { name: "Journal", href: "/goals/journal" },
      { name: "Review", href: "/goals/review" },
    ],
  },
  { id: "bills", name: "Subscriptions", short: "Bills", href: "/bills", icon: Receipt, status: "planned", description: "Recurring costs found in your transactions" },
];
