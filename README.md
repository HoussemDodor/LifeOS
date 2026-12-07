# LifeOS

Personal dashboard at **houssem.dodor.nl**. Next.js 15 (App Router) + Tailwind 4 + Supabase, deployed on Vercel.

## Run locally

```powershell
npm install
copy .env.example .env.local   # then fill in; AUTH_DEV_BYPASS=true skips login in dev
npm run dev
```

Without Supabase settings the screens show labelled sample data.

## What it does

Every screen uses the same bento card layout (`src/components/Card.tsx`). Status per feature: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md).

| Screen | What's on it |
|---|---|
| **Today** (`/`) | Day ribbon (meetings + training, clash warning), the 16:30 brief with emails that need action, open Notion tasks (tick off with undo), habits, tonight's journal, net-worth and training tiles; a small reset plan on spiral-alarm days |
| **Finance → Overview** | Net worth, data freshness (ING, DEGIRO), this month by category, accounts, holdings, recent transactions (fix category or Tikkie match), CSV upload |
| **Finance → Trends** | Rule-based verdict (no AI), net worth per month, saved per month vs the savings target, categories vs the usual, ING balance form |
| **Finance → Spending** | Monthly check-in: one button runs the spending coach and the portfolio analyst for last month. Report, savings target (+ "move to savings" task), promises, savings ideas, category fixes with undo, "Your actions" to add as Notion tasks |
| **Finance → Portfolio** | 75/25 core/satellite split vs your rules, put in vs worth, fees, vs an all-world fund, per-holding core/satellite switch |
| **Finance → Analyst** | Monthly portfolio review with web-sourced research, core make-up to approve, "Your actions", and "Ask the analyst" chat |
| **Health & training** | Weekly gym schedule (`src/modules/health/schedule.json`) with Hevy workouts on top, and Apple Health (steps, weight, calories) from an iPhone Shortcut. Hevy syncs on open (at most every 5 min), on "Sync now" and through its webhook; a logged workout ticks that day's "Train …" task in Notion |
| **Habits** | Daily habits, last 7 days editable, streaks, 12-week history |
| **Goals → Goals / Journal / Review** | Yearly goals in 12-week cycles with weekly lead measures and an execution score; evening journal; the Sunday review by the goal coach (three priorities for next week) |

On every Finance page: a chat bubble (spending coach or analyst) and an eye switch that hides all € amounts until tapped (hidden again each time the app opens). On Goals: the goal coach chat. The sidebar shows AI spend this month (every Claude call is logged in `ai_usage`) against `AI_SPEND_CAP_USD`. Web push (home-screen app): 21:30 journal reminder, 10:00 spiral alarm, Sunday 19:00 review, scheduled by Supabase `pg_cron` through `/api/cron/notify`.

### How the numbers work

- **ING**: CSV upload. Your exports have no balance column, so the bank balance is typed in once (Trends) with its date; every other day is worked out from the transactions.
- **DEGIRO**: Portfolio CSV (what you hold now) + Transactions CSV (buys and sells → money put in, fees). Each Portfolio upload also saves that day's real value in `net_worth_daily.investments`.
- **Spending**: your share after Tikkie paybacks; transfers, investing and paybacks are neither spending nor income; shop refunds lower spending.
- **Apple Health**: an iPhone Shortcut posts steps, calories and weight (as text, "102,5") to `/api/health/ingest` with a personal token.
- AI agents (coach, analyst, goal coach, chats, report actions) use Claude; LifeOS computes every total itself. LifeOS never moves money or trades; report actions only become Notion tasks when you tap.

## Structure

```
src/
  app/
    (app)/            signed-in screens: Today (/), finance/*, health, habits, goals/*
    login/            passkey sign-in, magic-link confirm page
    api/auth/         WebAuthn register/login, magic link, logout
    api/coach/        chat streaming for the coach, analyst and goal coach
    api/health/       Apple Health ingest (token)
    api/hevy/         Hevy webhook
    api/cron/notify/  push notifications, called by Supabase pg_cron
  components/         Card + Bento (layout), Sidebar, SectionTabs, PageSkeleton, Reveal, MoneyMask, Markdown, Sparkline
  modules/
    registry.ts       list of modules → sidebar + section tabs; add new areas here
    today/            brief + Notion tasks, DayRibbon
    finance/          imports, categories, Tikkie matching, trends, coach, analyst, report actions, portfolio
    health/           gym schedule, Hevy, Apple Health
    habits/           habits and streaks
    goals/            goals, journal, Sunday review, notifications, spiral alarm
  lib/                session (JWT cookie), passkeys, magic link, Notion, Supabase, formatting, AI usage
  middleware.ts       blocks every route except /login and /api/auth/* without a session
supabase/migrations/  database schema (0001–0019)
routines/             instructions for the 16:30 brief cloud routine
docs/                 requirements, decisions, finance-agents spec, research
.claude/skills/       vendored skills for motion, phone feel and speed (see SOURCES.md)
```

**Adding a module:** create `src/modules/<id>/`, add `src/app/(app)/<id>/page.tsx` and a `loading.tsx` with `<PageSkeleton />`, register it in `registry.ts`.

## Auth

- Passkeys only (WebAuthn, user verification required). Sessions are a signed HttpOnly cookie, valid 30 days.
- The first passkey is registered with `SETUP_TOKEN`. Rotate or remove that variable afterwards.
- Recovery: "Email me a sign-in link" sends a single-use 15-minute link to `OWNER_EMAIL` only (max 3 per hour). The link opens a confirm page and signs in on POST, so Outlook Safe Links pre-scanning can't use it up.
- `AUTH_DEV_BYPASS` is ignored when `NODE_ENV=production`.

## Deploy

This is set up for one person (Houssem). Making it usable for others is a far-future idea (REQUIREMENTS P15).

1. Supabase: new project (EU region) → run every file in `supabase/migrations/` in order (0001 → 0019). Tables have RLS on with no policies; only the server's service-role key reads them.
2. Vercel: import the GitHub repo, set the env vars from `.env.example` (`RP_ID=houssem.dodor.nl`, `APP_ORIGIN=https://houssem.dodor.nl`). Functions run in `dub1` (`vercel.json`), next to Supabase in `eu-west-1`.
3. Vercel → Domains → add `houssem.dodor.nl`. At Hostnet DNS add `CNAME houssem → cname.vercel-dns.com`.
4. Notion: notion.so/profile/integrations → New internal integration with **Read content, Update content and Insert content** → copy the secret into `NOTION_TOKEN`. On the **LifeOS Briefings** and **Tasks** (MyLife OS) databases: ••• → Connections → add the integration.
5. Open the site → "First time here? Set up a passkey" → enter `SETUP_TOKEN`. Add a second passkey from your phone, then remove `SETUP_TOKEN`.
6. Optional: Hevy key + webhook (Health), the Apple Health Shortcut (Health → setup card), notifications (Goals → Notifications card).

Every push to `main` deploys production. Secrets are never typed into chat: put them in `.env.production.local` and run `node scripts/push-secrets.mjs NAME`.

## Daily brief routine

A Claude Code cloud routine fires at 14:30 and 15:30 UTC; only the run that falls on **16:30 Amsterdam time** acts. It follows [`routines/morning-brief.md`](routines/morning-brief.md) (file name kept): it reads Outlook (read-only), adds action items to the Notion Tasks database (deduplicated on `Email ID`), adds tomorrow's training and "Prepare for …" tasks, and writes a page to **LifeOS Briefings** with what's left today and what's on tomorrow. Before 16:30 the Today screen shows yesterday's "tomorrow" part. To change its behaviour, edit that file and push. Manage it at claude.ai/code/routines.
