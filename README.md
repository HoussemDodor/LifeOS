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
| **Today** (`/`) | Day ribbon (meetings + training), the 16:30 brief, open Notion tasks (tick off with undo), habits, net-worth and training tiles, tomorrow |
| **Inbox & agenda** | Last 24h of Outlook mail from the brief, matched to today's meetings |
| **Finance → Overview** | Net worth, data freshness (ING, DEGIRO), this month by category, accounts, holdings, recent transactions (fix category or Tikkie match), CSV upload |
| **Finance → Trends** | Rule-based verdict (no AI), net worth per month, saved per month vs the savings target, categories vs the usual, ING balance form |
| **Finance → Check-in** | One button runs the spending coach + portfolio analyst for last month; target, promises, savings ideas, category fixes with undo |
| **Finance → Coach** | Chat with the spending coach (read-only tools over your data, memory) |
| **Finance → Portfolio** | 75/25 core/satellite split vs your rules, put in vs worth, fees, vs an all-world fund, per-holding core/satellite switch |
| **Finance → Analyst** | Monthly portfolio review with web-sourced research, plus "Ask the analyst" chat |
| **Health & training** | Weekly gym schedule (`src/modules/health/schedule.json`) with Hevy workouts on top: done/missed per day, sessions this week, weeks in a row on plan, recent workouts. Hevy syncs when Today or Health opens (at most every 5 min), on "Sync now" and through Hevy's webhook; a logged workout ticks that day's "Train …" task in Notion once |
| **Habits** | Daily habits, last 7 days editable, streaks, 12-week history |

The sidebar shows AI spend this month (every Claude call is logged in `ai_usage`) against `AI_SPEND_CAP_USD`.

### How the numbers work

- **ING**: CSV upload. Your exports have no balance column, so the bank balance is typed in once (Trends) with its date; every other day is worked out from the transactions.
- **DEGIRO**: Portfolio CSV (what you hold now) + Transactions CSV (buys and sells → money put in, fees). Each Portfolio upload also saves that day's real value in `net_worth_daily.investments`.
- **Spending**: your share after Tikkie paybacks; transfers, investing and paybacks are neither spending nor income; shop refunds lower spending.
- AI agents (coach, analyst, chats) use Claude; LifeOS computes every total itself. LifeOS never moves money or trades.

## Structure

```
src/
  app/
    (app)/            signed-in screens: Today (/), inbox, finance/*, health, habits
    login/            passkey sign-in, magic-link confirm page
    api/auth/         WebAuthn register/login, magic link, logout
  components/         Card + Bento (layout), Sidebar, SectionTabs, Sparkline, Markdown
  modules/
    registry.ts       list of modules → sidebar + section tabs; add new areas here
    today/            brief + Notion tasks, DayRibbon
    finance/          imports, categories, Tikkie matching, trends, coach, analyst, portfolio
    health/           gym schedule
    habits/           habits and streaks
  lib/                session (JWT cookie), passkeys, magic link, Notion, Supabase, formatting, AI usage
  middleware.ts       blocks every route except /login and /api/auth/* without a session
supabase/migrations/  database schema (0001–0012)
routines/             instructions for the 16:30 brief cloud routine
docs/                 requirements, decisions, finance-agents spec, research
```

**Adding a module:** create `src/modules/<id>/`, add `src/app/(app)/<id>/page.tsx`, register it in `registry.ts`.

## Auth

- Passkeys only (WebAuthn, user verification required). Sessions are a signed HttpOnly cookie, valid 30 days.
- The first passkey is registered with `SETUP_TOKEN`. Rotate or remove that variable afterwards.
- Recovery: "Email me a sign-in link" sends a single-use 15-minute link to `OWNER_EMAIL` only (max 3 per hour). The link opens a confirm page and signs in on POST, so Outlook Safe Links pre-scanning can't use it up.
- `AUTH_DEV_BYPASS` is ignored when `NODE_ENV=production`.

## Deploy

1. Supabase: new project (EU region) → SQL editor → run `supabase/migrations/0001_init.sql`.
2. Vercel: import the GitHub repo, set env vars from `.env.example` (`RP_ID=houssem.dodor.nl`, `APP_ORIGIN=https://houssem.dodor.nl`).
3. Vercel → Domains → add `houssem.dodor.nl`. At Hostnet DNS add `CNAME houssem → cname.vercel-dns.com`.
4. Notion: notion.so/profile/integrations → New internal integration (read content + update content, so tasks can be ticked off) → copy the secret into `NOTION_TOKEN`. On the **LifeOS Briefings** and **Tasks** (MyLife OS) databases: ••• → Connections → add the integration.
5. Open the site → "First time here? Set up a passkey" → enter `SETUP_TOKEN`. Add a second passkey from your phone.

## Daily brief routine

A Claude Code cloud routine fires at 14:30 and 15:30 UTC; only the run that falls on **16:30 Amsterdam time** acts. It follows [`routines/morning-brief.md`](routines/morning-brief.md) (file name kept): it reads Outlook (read-only), adds action items to the Notion Tasks database (deduplicated on `Email ID`), adds tomorrow's training and "Prepare for …" tasks, and writes a page to **LifeOS Briefings** with what's left today and what's on tomorrow. Before 16:30 the Today screen shows yesterday's "tomorrow" part. To change its behaviour, edit that file and push. Manage it at claude.ai/code/routines.
