# LifeOS: how to work on this project

Houssem changes LifeOS **only through chat**. He doesn't edit files himself.
Every request ("add X", "change the colour of Y", "the brief should also…")
goes through the loop below, from idea to live site, and ends with a short
plain-language report of what changed and where to see it.

## The change loop (always all steps)

1. **Understand.** Restate the change in one line. **Always ask for
   clarification** when anything is unclear, open to more than one reading, or
   depends on something only Houssem knows (his accounts, amounts, preferences,
   priorities): ask before acting, never fill the gap with an assumption. Put
   the questions in one message, each with a recommendation. A question that
   comes up mid-task: stop and ask, don't silently pick a default. Always ask
   first for anything touching money, auth or data deletion. Only when the
   request is fully clear: say in one line what you understood and go.
2. **Edit** the code in this repo (`C:\dev\LifeOS\app`).
3. **Build**: `npm run build` must pass (type check + lint included).
4. **Preview** UI changes: start the `lifeos-dev` launch config
   (http://localhost:3000, login skipped locally via `AUTH_DEV_BYPASS`). Check
   desktop **and** phone width (375px), take a screenshot, fix what looks off.
   Locally there is no Supabase or Anthropic key, so Finance, Goals, Health
   and Habits show labelled sample data; **Notion is real**, so never tick a
   task or press "Add to my tasks" in the preview. Don't run `npm run build`
   while the preview runs (they share `.next`; restart the preview after).
5. **Commit and push** to `main` (git author `houssem@dodor.nl`; Vercel blocks
   other authors). Pushing to `main` **deploys production automatically**.
6. **Verify live**: `npx vercel@65.15.0 ls lifeos` until the newest deployment
   is `● Ready`, then check https://houssem.dodor.nl. The local shell may cache
   an old DNS answer; use `curl --resolve houssem.dodor.nl:443:216.198.79.1 …`.
7. **Update** `docs/REQUIREMENTS.md` (status column) when a requirement moves.
8. **Report**: what changed, live link, anything Houssem must do or check.

Bigger features: propose a short plan first, build in small deployable steps.

## Map

| Where | What |
|---|---|
| `src/modules/registry.ts` | List of modules → sidebar. New area = new entry here |
| `src/modules/<id>/` | A module's types, data access, components |
| `src/app/(app)/<id>/page.tsx` | A module's screen (signed-in area) |
| `src/app/login/`, `src/app/api/auth/` | Passkey login, magic-link recovery |
| `src/middleware.ts` | Login gate for every route except `/login` and `/api/auth/*` |
| `src/lib/notion.ts`, `src/modules/today/data.ts` | Reads briefing + tasks from Notion; ticks tasks off, creates tasks |
| `src/lib/supabase.ts` | Server-only Supabase client (secret key) |
| `src/components/Card.tsx` | `Card`, `Bento`, `row()`: the card layout every screen uses |
| `src/modules/finance/trends.ts` | Trends numbers: months, net worth walk-back from the ING balance, verdict rules |
| `src/modules/finance/actions.ts` | ING/DEGIRO CSV import (also saves the daily portfolio value) |
| `src/modules/finance/coach.ts`, `analyst.ts` | The spending coach and portfolio analyst runs (Claude) |
| `src/modules/finance/report-actions.ts`, `task-actions.ts` | "Your actions": 0–3 one-off actions per report, added to Notion on tap |
| `src/components/MoneyMask.tsx` | The eye switch that hides € amounts on Finance (CSS highlight, no DOM changes) |
| `src/modules/goals/` | Goals, journal, Sunday review (goal coach), push notifications, spiral alarm |
| `src/modules/health/` | Gym schedule, Hevy sync, Apple Health ingest (`/api/health/ingest`) |
| `src/modules/watch/watch.ts` | Failure alerts: hourly check (brief, scheduled calls, Apple Health, AI budget), push + card on Today |
| `src/lib/ai-usage.ts` | Logs every Claude call (`recordUsage`); the sidebar AI meter. New AI feature = new name here + in the `ai_usage` check constraint |
| `docs/finance-agents.md` | Spec for the spending coach and portfolio analyst |
| `supabase/migrations/` | Database schema history |
| `routines/morning-brief.md` | Instructions for the 16:30 cloud brief routine |
| `docs/REQUIREMENTS.md` | Requirements checklist: the definition of done |
| `docs/research.md`, `docs/decisions.md` | Original research and interview decisions |

## Design rules (keep the app coherent)

- Tokens live in `src/app/globals.css` (`--ink`, `--surface`, `--line`,
  `--text`, `--muted`, `--faint`, `--dawn` accent, `--gain`, `--loss`). Use the
  Tailwind names (`bg-surface`, `text-muted`, `text-dawn`…). No new hex colours
  in components.
- Type: Schibsted Grotesk (UI) + Newsreader serif (only for written prose like
  the brief). Sentence case; no all-caps labels; no "→" in buttons.
- One accent (`dawn`) used sparingly: "now", today's items, primary buttons.
- Layout is **bento cards** (chosen 2026-12-05): screens put each block in a
  `<Card>` (`src/components/Card.tsx`) inside a `<Bento>` grid that names its
  areas for phone (2 columns) and desktop (12 columns). Cards differ in size by
  importance (`hero` / `base` / `tile`); no drop shadows, no gradient washes.
  Every screen in the app uses it. Inside a card, rows still
  use hairlines (`border-line`).
- Every screen must work at 375px wide. Keyboard focus stays visible.
- Money: format with `eur()` (`src/lib/format.ts`, Dutch notation). On Finance
  pages every "€ …" in text is hidden by the eye switch automatically; amounts
  drawn as SVG `<text>` need the `money-svg` class.
- Navigation: modules come from `registry.ts` (desktop sidebar, phone bottom tab
  bar). Pages inside a module are listed in its `sections` and shown as tabs by
  a `layout.tsx` with `<SectionTabs>` (see `finance/layout.tsx`). No "back"
  links and no link lists to sub-pages inside page content.
- For new screens, load the **frontend-design** skill first (installed as a
  plugin; the file is also at `~/.claude/plugins/marketplaces/claude-plugins-official/plugins/frontend-design/skills/frontend-design/SKILL.md`); for charts the
  **dataviz** skill.
- Project skills in `.claude/skills/` (fixed copies, see `SOURCES.md`): for
  motion **find-animation-opportunities** (proposes, then Houssem approves) and
  **animate**; for phone feel **mobile-native**; for screen transitions
  **react-view-transitions**; for speed **react-best-practices**.
- Every module screen has a `loading.tsx` with `<PageSkeleton>`, so a tap
  answers at once. A new module gets one too.
- Functions run in Vercel `dub1` (Dublin, `vercel.json`), next to Supabase in
  `eu-west-1`. Keep them together.

## Data and services

- **Notion** (the app uses `NOTION_TOKEN`: reads briefings and tasks, ticks
  tasks off, creates tasks from finance reports, so the integration needs
  Read, Update and Insert content; the routine writes via the Notion connector):
  - LifeOS Briefings data source `4245cbad-13bf-81ba-be97-000b9e090693`
  - Tasks (MyLife OS) data source `1d85cbad-13bf-801d-a422-000b4a8d0294`:
    `Task`, `Due Date`, `Project`, `Email ID`, unnamed checkbox = done
- **Supabase** project `ujadkakhgsimuaxsuwgr` (EU). Schema changes: apply with
  the Supabase MCP (`apply_migration`) **and** save the same SQL as the next
  numbered file in `supabase/migrations/`. RLS on, no policies; grant new
  tables to `service_role` only. Run `get_advisors` after DDL.
- **Vercel** project `lifeos` (team `houssems-projects-50aed272`). Use
  `npx vercel@65.15.0` (older CLIs misreport status). In the PowerShell
  terminal panel call `npx.cmd` (script execution is blocked).
- **Brief routine** (16:30): cloud routine `trig_01W2fjukTdrkesjs2kb1pFKM`
  (claude.ai/code/routines), fires 14:30 + 15:30 UTC, acts only at 16:30
  Amsterdam. To change its behaviour, edit `routines/morning-brief.md` and push.

## Secrets and settings

- Never put secrets in chat, code, commits or logs. Never ask Houssem to paste
  one into the chat.
- **Non-secret** setting: `printf '%s' value | npx vercel@65.15.0 env add NAME production`.
- **Secret** setting: Houssem pastes it into `.env.production.local`
  (gitignored), then runs `node scripts/push-secrets.mjs NAME` himself.
- Env changes only apply after a redeploy (`npx vercel@65.15.0 deploy --prod --yes`
  or any push). Removing a variable needs Houssem's interactive confirmation.

## Guardrails

- Don't weaken the login gate, middleware matcher, passkey verification or
  session cookie flags. `AUTH_DEV_BYPASS` must stay ignored in production.
- Outlook stays read-only for the routine. LifeOS never moves money or places
  trades.
- Finance and portfolio features are analysis against Houssem's own rules, not
  licensed advice (see REQUIREMENTS F6).
