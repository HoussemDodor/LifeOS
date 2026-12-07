# LifeOS: decisions log

## Interview round 1 (2026-11-26)

| Topic | Decision |
|---|---|
| Mail + agenda | Microsoft 365 / Outlook only (already connected to Claude) |
| Hosting | **Vercel + Supabase**. The domain stays at Hostnet, and a CNAME record points the subdomain to Vercel. (Hostnet can run Node.js and already hosts a Next.js app, but the user prefers the easier route.) |
| Finance | **ING** (current/savings) via PSD2 (Enable Banking/Tink) or CSV import. **DEGIRO** via CSV export plus live prices. **Crypto** via exchange API or wallet addresses. |
| To-do | An existing **Notion to-do database**. The morning job **adds tasks automatically**, deduplicated, with a link to the email and a due date. |
| Schedule | **07:00 every day**, including weekends, as a cloud routine |

## Interview round 2 (2026-11-26)

| Topic | Decision |
|---|---|
| Login | **Passkey only**, inside the app (no Cloudflare Access layer). Recovery is an **email magic link** to the Outlook address. Every route and API is protected server-side, with rate limiting on the magic link. |
| Look | **Dark, calm, minimal** (Linear/Raycast feel), built with the frontend-design skill |
| Language | **English** UI and briefings |
| Modules | v1: **Today (home)**, **Inbox & Agenda** (removed 2026-12-07: Today and the brief cover it), **Finance**. Later: **Health & habits**, **Goals & journal**, **Subscriptions & bills** (recurring costs detected from ING transactions) |
| Crypto | ~~**Bitvavo**, through a read-only API key~~ Dropped 2026-12-05: no longer invests in crypto |
| Mail scope | Last 24h of the **Inbox only**. Newsletters, promotions and notifications are counted but never turned into to-dos. |
| Health sources | **Hevy** (workouts; has an official API with Hevy Pro) and **Apple Health** (no web API; an iOS app such as Health Auto Export pushes the data to a LifeOS webhook) |

## Round 3 (2026-11-26)

| Topic | Decision |
|---|---|
| Subdomain | **houssem.dodor.nl** (CNAME at Hostnet → Vercel) |
| Notion to-do DB | **Tasks** in *MyLife OS → Database & Pages → Databases* (`collection://1d85cbad-13bf-801d-a422-000b4a8d0294`). Fields: `Task` (title), `Due Date` (date), `Project` (relation), plus an unnamed checkbox (done). Deduplication of email action items runs through an `Email ID` text property the routine fills (added after this decision; the old `tasks_cache` table from migration 0001 is no longer used). |
| Recovery email | Sent through Resend to `OWNER_EMAIL` only |
| Design | The frontend-design skill was applied: graphite-indigo base, a dawn-amber accent, Schibsted Grotesk + Newsreader, and a "day ribbon" as the one bold element |

## 2026-12-05

| Topic | Decision |
|---|---|
| Trends (F4) | New Finance → Trends tab. Verdict from fixed rules, no AI cost. Past investment values count at money put in; every DEGIRO upload adds a real value |
| ING balance | His ING exports have no balance column, so he types the balance in once with its date; LifeOS works back and forward from the transactions. (Re-uploading an export *with* the balance column would duplicate rows: the import's dedupe hash includes the balance.) |
| Layout | **Bento cards** on every screen (Today first, then all). Same dark palette, dawn accent and fonts; no drop shadows or gradient washes. Replaces the earlier "hairlines, no cards" rule |
| Crypto | Dropped: no Bitvavo, no crypto rules |

## Still open
- GitHub: no connector or CLI is available in this session yet. The code is committed locally in `app/`.
- How the cloud routine writes to Supabase: a token-protected `POST /api/ingest/briefing` endpoint (next step)
