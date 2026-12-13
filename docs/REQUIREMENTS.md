# LifeOS requirements

The checklist to measure LifeOS against. Tick an item only when it works in
production at houssem.dodor.nl, not just locally.
Status key: ✅ done · 🟡 built, not live/verified · ⬜ not started.
Items marked *(suggested)* were added by Claude as improvements on the original ask.

Last updated: 2026-12-13 (failure alerts P17; feature requests S1–S4, C1–C2; App Store direction in P15; tab bar after typing P16; Inbox & agenda page removed; report actions F10, hidden amounts F11; header blur P14 and multi-user idea P15 noted)

## 1. Platform

| # | Requirement | Status |
|---|---|---|
| P1 | Web app on my own subdomain **houssem.dodor.nl** | ✅ live on Vercel + Supabase, HTTPS |
| P2 | Password protected: **passkey login only**, email magic link to recover a lost device | ✅ passkeys (Windows + iPhone), setup code removed, email recovery via Resend tested end-to-end |
| P9 | *(suggested)* Send recovery mail from my own domain instead of `onboarding@resend.dev` (Resend domain + DNS records) | ⬜ optional |
| P8 | *(suggested)* Auto-deploy on every push (connect Vercel's GitHub app to the repo) | ✅ push to `main` = production |
| P10 | Change the app entirely through chat (no manual file edits) | ✅ change loop in `CLAUDE.md`, local preview with real Notion data |
| P3 | Beautiful: dark, calm, minimal design (frontend-design skill) | ✅ |
| P4 | Expandable: every area is a module (folder + route + one line in `src/modules/registry.ts`) | ✅ |
| P5 | English interface and briefings | ✅ |
| P6 | Works on phone as well as desktop | ✅ |
| P7 | Installable as a home-screen app on iPhone (PWA manifest + icon), opens full screen | ✅ manifest, dawn icon, standalone mode, status-bar safe area |
| P11 | AI usage and costs tracker in the bottom-left of the sidebar: token use and spend of the LifeOS AI agents (spending coach, portfolio analyst, chats), e.g. this month vs the API spend cap | ✅ every Claude call logged in `ai_usage`; sidebar shows this month in US$ vs `AI_SPEND_CAP_USD` ($10), per feature on hover |
| P12 | *(suggested)* Modern card layout: bento cards of different sizes on every screen, same dark palette and dawn accent | ✅ 2026-12-05: `Card`/`Bento` in `src/components/Card.tsx`; every screen (Today, Finance, Health, Habits, Goals) |
| P13 | Feels fast and smooth on the phone, with purposeful animation (asked 2026-12-07) | 🟡 step 1 live 2026-12-07: functions moved to Dublin next to the database (a database round trip 0,24 → 0,16 s), loading skeleton on every screen so a tap answers at once. Step 2 live 2026-12-07 (mobile-native skill): no tap flash, press feedback on touch-down, instant taps, 16 px fields on touch screens (no zoom), no selectable control labels, no page bounce. Step 3 live 2026-12-07: the six approved animations (chat panel as sheet / from the bubble, tick pop, messages rise in, chat messages rise in, sections open with height + fade, screen content fades in 150 ms); rejected on purpose: tab slides, number count-ups, chart grow-ins. To confirm on his iPhone. Skills vendored in `.claude/skills` |
| P14 | The header on the phone looks blurry at the top (reported 2026-12-07) | ⬜ open: still there on his iPhone after the tab-bar and motion changes; not investigated yet (parked by Houssem 2026-12-07). Needs: home-screen app or Safari, and a screenshot |
| P16 | Phone tab bar stays at the bottom after typing in a field (reported 2026-12-11: after the journal, the bottom menu stayed pushed up) | 🟡 fix live 2026-12-11: iOS scrolls the whole page up to keep a field above the keyboard and sometimes leaves it there; `KeyboardFix` puts the page back when the keyboard closes (phone layout only). Confirmed fixed on the Journal page; still happened on Today (the journal card disappears after saving), so 2026-12-13 the form closes the keyboard before saving and the reset checks twice. To confirm on Today on his iPhone |
| P17 | Failure alerts: tell me when something that runs on its own breaks (asked 2026-12-13) | 🟡 live 2026-12-13: an hourly check (pg_cron `lifeos-watch` → `/api/cron/notify?slot=watch`, `src/modules/watch/watch.ts`, migration 0020) looks for: today's brief missing in Notion after 17:00; scheduled calls (journal reminder, spiral alarm, Sunday review, the check itself) that failed or didn't run; no Apple Health data for two full days; the monthly AI budget used up. Each problem is pushed once when it appears and shows on Today until it's gone. Not watched, by choice: failed AI runs (Sunday review, coaches). If LifeOS itself is down the check can't run; it reports the failed calls once it's back |
| P15 | *(far future, a reminder)* Deploy LifeOS so other people can use it too | ⬜ idea only, a very big task. It would need, at least: an account per person (passkeys per user instead of one `OWNER_EMAIL`), every table scoped per user (`user_id` + real RLS policies instead of the single service-role key), per-user connections (their own Notion workspace via OAuth, Outlook, Hevy, Apple Health token, bank and broker exports), the personal parts moved out of code (gym schedule JSON, payday 24th, Houssem's investing rules and coach voice in the prompts, the Amsterdam time zone), a brief routine per user instead of one cloud routine, AI costs and caps per user (or bring your own Anthropic key), onboarding, a privacy policy and data export/delete, and a decision on hosting (one shared site vs a self-host template people deploy to their own Vercel + Supabase; the template is the smaller step). **Direction 2026-12-13:** an App Store app for the Dutch market, Notion replaced by built-in tasks. Rough route: multi-user while Houssem is the only user, then a bank connection via a licensed PSD2 provider (Tink, Enable Banking, Yapily, Salt Edge; DEGIRO stays CSV), Dutch UI, privacy work (AVG: health and money data, DPIA, processing agreements, delete/export) and a legal check (AFM: the analyst stays insight, not advice), a web-app beta for 5 to 10 people, then a Capacitor wrapper with Apple Health and push. Open, for later: free or paid (AI costs suggest a subscription), iPhone only, KvK registration, which integrations at launch, NL and/or EN. Rule meanwhile: flag any change that would be hard to undo when going multi-user |

## 2. Inbox, agenda and to-dos

| # | Requirement | Status |
|---|---|---|
| I1 | Summarise my Outlook email (last 24h, Inbox, newsletters skipped) | ✅ routine live |
| I2 | Link emails to agenda items | ✅ routine live. The Inbox & agenda page that showed these links was removed 2026-12-07 at Houssem's request: meetings are on Today's day ribbon, emails that need action in the brief; /inbox now opens Today |
| I3 | Add action items to my Notion **Tasks** database (MyLife OS), automatically, without duplicates | ✅ routine live |
| I4 | Runs every day at **16:30** Amsterdam time (moved from 07:00 on 2026-11-28): what's left for today + what's on tomorrow | ✅ routine rescheduled; first 16:30 brief on 29 Nov |
| I5 | Show the briefing, agenda and open tasks on the dashboard | ✅ confirmed by Houssem 2026-12-06 |
| I6 | *(suggested)* Tick off a Notion task from the dashboard | ✅ checkbox + undo on Today; confirmed by Houssem 2026-12-06 |

## 3. Finance

| # | Requirement | Status |
|---|---|---|
| F1 | ING current and savings accounts and transactions | 🟡 current account live via CSV upload (used for the October check-in); the savings account export hasn't been uploaded yet. Live sync via Enable Banking possible later |
| F2 | DEGIRO portfolio | ✅ live: Portfolio + Transactions CSV in the same upload as ING; real export loaded 2026-11-27 |
| F3 | ~~Bitvavo crypto~~ | ❌ dropped 2026-12-05: Houssem no longer invests in crypto; Bitvavo sync and crypto rules removed |
| F4 | Net worth over time, spending by category, savings | ✅ Finance → Trends: rule-based verdict (no AI), net worth per month (ING balance worked back from transactions + DEGIRO at money put in; real values from every DEGIRO upload, saved in `net_worth_daily`), saved per month vs the target, categories vs the usual. The ING savings account isn't in it until that export is uploaded (F1). His ING exports have no balance column, so the bank balance is typed in once on the Trends tab (amount + date; entered 2026-12-06); LifeOS works back and forward from the transactions |
| F5 | Subscriptions and recurring costs detected from transactions | 🟡 partly: the coach finds recurring costs (`recurring_costs`), price changes and stopped paybacks; the Subscriptions module itself isn't built |
| F6 | **Monthly portfolio review**, see below and [finance-agents.md](finance-agents.md) | ✅ the portfolio analyst (F9): Analyst tab, monthly with the check-in |
| F7 | Monthly check-in: upload, see data freshness, press one button that runs both agents; reports saved per month | ✅ live at /finance/spending (the Spending tab, called Check-in until 2026-12-05): one button runs the spending coach and the portfolio analyst; reports saved per month |
| F8 | **Spending coach** agent: blunt Gen Z briefing, proposes a savings target, Tikkie netting, category fixes, tracks 1–3 promises per month, chat with memory ([spec](finance-agents.md)) | ✅ report live (target proposal, promises + scoring, category fixes with undo); chat live in the finance chat bubble (bottom right on every finance page; was the Coach tab until 2026-12-05; read-only tools over your data, saved chats, memory of check-ins and earlier chats, stops at the monthly AI cap) |
| F9 | **Portfolio analyst** agent: core–satellite 75/25 (satellite = single stocks; crypto rule dropped 2026-12-05), trim advice only above 50% satellite, web-sourced stock checks, chat with memory ([spec](finance-agents.md)) | ✅ 4a + 4b live: Portfolio tab (split vs 75/25, trim line, put in vs worth, fees) and Analyst tab (monthly review: web research per stock with dated sources, fund facts and overlap, core make-up to approve; runs with the check-in or on its own); 4c live: Portfolio compares your result with the same euros on the same days in Vanguard FTSE All-World (prices from Yahoo Finance's public data; left out if unavailable), and the analyst gets it too; step 5 live: Analyst → Ask the analyst (also in the finance chat bubble, which opens on the analyst on Portfolio and Analyst), a read-only chat with memory over your portfolio and reports, web search with checked source links |
| F10 | Actions from the spending and portfolio reports become tasks, so they come back daily (asked 2026-12-07) | 🟡 live 2026-12-07: after each report a small AI step (`report_actions`, about US$ 0,02) picks 0–3 one-off actions; a "Your actions" card at the top of both reports adds each one to the Notion Tasks list on tap, never on its own. Money actions on the next payday (24th), others within a week. The active savings target has a "Move € X to savings" task button (once per payday). November reports get their actions once on first open. To do by Houssem: give the Notion integration "Insert content", then test with one task. Monthly-rule counters on Today come later |
| F11 | Finance amounts hidden until tapped (asked 2026-12-07) | 🟡 live 2026-12-07, to confirm on his iPhone: one eye switch next to the Finance tabs (icon only on the phone). Every € amount on the Finance pages, including report text, chat, tooltips and chart axes, is covered by a bar until shown; percentages stay visible. Hidden again whenever the app is opened fresh. Uses the CSS Custom Highlight API (iOS 17.2+); typed amounts in fields show as dots |

### F6: Monthly portfolio review

> Superseded in detail by [finance-agents.md](finance-agents.md) (2026-11-27): core–satellite policy and the portfolio analyst agent.

**Ask:** once bank and broker are connected, add a skill that analyses my
portfolio, integrated in the dashboard, with a monthly report on whether to
change my positions and which trades or ETFs to consider.

**How it should work** *(suggested refinement)*:

- **I set the rules first.** A short *investment policy* in LifeOS: target
  allocation (e.g. % global equity / emerging markets / bonds / crypto / cash),
  monthly investment amount, risk limits (max % in one stock, max % crypto),
  ETFs I'm willing to hold, and an emergency-fund floor on ING savings.
- **Monthly report (1st of the month, cloud routine)**, saved in LifeOS and
  linked from the Finance tab:
  - allocation now vs my targets, and the drift
  - the buys/sells that would bring me back to my own targets with this
    month's investment amount (buy-only rebalancing first, to avoid selling)
  - concentration and overlap between ETFs, total costs (TER, DEGIRO fees),
    currency exposure
  - performance vs a simple benchmark (e.g. a global all-world ETF)
  - ETFs from my allowed list that fit a gap, with cost and index facts
  - Box 3 (Dutch wealth tax) reminder around the January 1 reference date
- **Guardrails:**
  - LifeOS **never places trades**. Every trade is done by me in DEGIRO or ING.
  - The report is analysis against my own rules, not licensed financial advice. Big
    decisions can go to a licensed adviser.
  - Price and fund data comes from a named source with a date on every report.
- Skill: look for or build a `portfolio-review` skill at that time (skill-creator),
  fed by LifeOS's holdings data.

## 4. Health and training

| # | Requirement | Status |
|---|---|---|
| H1 | Fixed gym schedule built into my routines (below) | ✅ Today ribbon + clash warning, Health & training screen, morning brief (schedule in `src/modules/health/schedule.json`) |
| H2 | Hevy workouts synced (Hevy API, needs Hevy Pro) | ✅ confirmed working 2026-12-06: sync to Supabase (on open, "Sync now", Hevy webhook), Health shows done/missed per day, sessions this week, weeks-on-plan streak, recent workouts; Today's Training tile shows "Done"; a logged workout ticks that day's Notion "Train …" task. |
| H3 | Apple Health (steps, weight, calories) via the free iPhone **Shortcuts** app → `/api/health/ingest` (was: Health Auto Export; changed 2026-12-06 to avoid a paid app) | ✅ confirmed working 2026-12-06 (Shortcut built, calorie target entered): token made on Health (only a hash stored), Shortcut steps on the same card, Body & food card (7-day weight average, steps this week, weekly calorie budget = daily target × days logged, plus today so far vs the daily target, kept neutral; 2026-12-06 the card became two rows, Today and This week, with empty spots that say why); the Shortcut sends weight as a Text field ("102,5") and the app parses it, because a Number field dropped the decimal comma; goals' steps and calorie measures fill in by themselves, the health goal shows the weekly weight average. Sleep not included |
| H4 | Habit streaks | 🟡 live: Habits screen (tick last 7 days, current/best streak, 12-week history) + Today block, Supabase `habits`/`habit_checks`; confirm by adding your habits |

### H1: Gym schedule

| Day | Session |
|---|---|
| Monday | Rest |
| Tuesday | Push, 18:30–19:45 |
| Wednesday | Pull, 18:30–19:45 |
| Thursday | Legs, 18:30–19:45 |
| Friday | Rest |
| Saturday | Upper body, 11:00–12:15 |
| Sunday | Legs, 11:00–12:15 |

**Integration** *(suggested)*:

- The 16:30 briefing names today's session (if still to come) and tomorrow's ("Push day: chest, shoulders,
  triceps") and warns if a meeting overlaps my usual gym time.
- The Today screen shows the session on the day ribbon.
- With Hevy connected: did I train as planned, weekly adherence (5/5) and streak on the Health screen 🟡 (2026-12-05).
  Progressive-overload hints were not chosen for now; the brief doesn't read Hevy yet.
- The 16:30 brief adds tomorrow's session to Notion as a task ("Train leg day (11:00)"); a skipped one stays open as overdue. ✅ (2026-11-28)
- The 16:30 brief also adds "Prepare for …" tasks for meetings that need preparation. ✅ (2026-11-28)
- *(Optional)* Add the sessions to my Outlook calendar as recurring blocks.
  This needs my go-ahead and a usual training time.

## 5. Later modules (from the interview)

| # | Requirement | Status |
|---|---|---|
| G1 | Goals and journal: yearly/quarterly goals, daily notes, reflections | ✅ confirmed 2026-12-06 (goals approved, notifications on, first Sunday review ran on schedule at 19:00 and saved its report). Step 1 live 2026-12-05: Goals tab (one goal per area, 12-week cycles from Mon 4 Jan 2027, lead measures ticked weekly or filled in from Hevy and DEGIRO, weekly execution score with an 85% on-track line, 12-week strip, approve/edit drafts, "When you slip" reset plan) and Journal tab (evening entry: mood, energy, win, what got in the way, a free line; 2 days catch-up; last-two-weeks view); Today shows the entry from 21:30. Step 2 (Apple Health) see H3. Step 3 live 2026-12-06: web push to the home-screen app (Notifications card on Goals: turn on, test, turn off), 21:30 journal reminder when tonight's entry is missing, 10:00 spiral alarm when steps were under 2.500 on both of the last two days (days without steps data never count; changed 2026-12-06 from the looser 2-of-5-signs rule), at most once a day and not two days running; Today shows the reset plan on alarm days. Scheduled by Supabase pg_cron (token in Vault, hash in `api_tokens`).  Step 4 live 2026-12-06: Sunday review by the goal coach (Review tab; runs Sundays 19:00 via pg_cron and sends a push, or by hand): blunt verdict per goal, patterns from journal + Apple Health + Hevy, three priorities for next week to keep, reword or drop, then tick off on Goals; restart-first and no shaming in weeks where the spiral alarm fired. Goal coach chat in the bubble on the Goals pages (read-only lookups over goals, journal, Apple Health, workouts, earlier reviews). Costs show in the AI meter as Sunday review / Goal coach chat |
| M1 | Claude can query LifeOS data (own MCP server, as in Edi Life OS) | ⬜ |

## 6. Feature requests (2026-12-13, ideas only: not planned yet)

Houssem's wishes for later. Nothing here is scheduled; the open questions get answered when one is picked up. Suggested order when it starts: S1, S2, S3, S4, C1, each live on its own.

| # | Request | Status |
|---|---|---|
| S1 | Settings screen (gear in the sidebar; top bar on the phone). Choices stored so that each user can have their own later | ⬜ idea |
| S2 | Look: light, dark or follow the phone, with a few ready-made palettes (each in light and dark). No free colour picker (contrast). Every screen and chart checked in both modes | ⬜ idea |
| S3 | Modules on/off: a module that is off leaves the menu **and** the coaches and brief stop mentioning it. Today and Settings always on. Open: phone tab bar fits 5, so 4 modules + "More", or the user picks which modules sit in the bar | ⬜ idea |
| S4 | Agent personality, one setting for all agents: Blunt (default), Gentle, Brutal (swears), plus fun ones (ideas: Dutch aunt, Drill sergeant, Stoic philosopher, Hype man; to choose). Changes only the tone, never the numbers, the rules or the "not advice" line. The 16:30 brief comes later (written by the routine, outside the app) | ⬜ idea |
| C1 | Career module: a master resume (all jobs, side projects, skills, certifications, education); a career coach chat that asks questions and adds what it learns to the master resume (Houssem approves each addition); paste a job-posting link (or its text, as many job sites block reading) and the AI writes a tailored resume as a PDF. Open: language per posting or fixed, one simple layout or templates | ⬜ idea |
| C2 | Other module ideas, weighed and parked: a watchlist for movies, series and anime (fun, free databases; the movie one is non-commercial only); a notes module (advised against: competes with Apple Notes and Notion, the journal covers personal writing). A real third-party module marketplace is a platform project, out of scope; S3 gives the same feel | ⬜ idea |
