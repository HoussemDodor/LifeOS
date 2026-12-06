-- Sunday review by the goal coach (G1 step 4) and the goal coach chat.
--   goal_reviews     one run per reviewed week (Monday); the latest done one counts
--   goal_priorities  the coach proposes 3 for next week; Houssem accepts or edits them

create table goal_reviews (
  id uuid primary key default gen_random_uuid(),
  week date not null,               -- Monday of the week that was reviewed
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  trigger text not null default 'manual' check (trigger in ('manual', 'schedule')),
  facts jsonb,
  report jsonb,
  model text,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index goal_reviews_week_idx on goal_reviews (week desc, created_at desc);

create table goal_priorities (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references goal_reviews (id) on delete cascade,
  week date not null,               -- Monday of the week the priority is for
  text text not null check (char_length(text) between 1 and 200),
  why text,
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'dropped')),
  done boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index goal_priorities_week_idx on goal_priorities (week, sort);
create index goal_priorities_review_idx on goal_priorities (review_id);

alter table goal_reviews enable row level security;
alter table goal_priorities enable row level security;
revoke all on goal_reviews, goal_priorities from anon, authenticated;
grant select, insert, update, delete on goal_reviews, goal_priorities to service_role;

-- The goal coach gets its own chats and its own line in the AI costs.
alter table coach_chats drop constraint coach_chats_agent_check;
alter table coach_chats add constraint coach_chats_agent_check check (agent in ('coach', 'analyst', 'goals'));
alter table ai_usage drop constraint ai_usage_feature_check;
alter table ai_usage add constraint ai_usage_feature_check
  check (feature in ('coach', 'analyst', 'coach_chat', 'analyst_chat', 'goal_review', 'goal_chat'));

-- Sunday 19:00 Amsterdam = 18:00 UTC (winter) / 17:00 UTC (summer); the route ignores the twin.
select cron.schedule('lifeos-review-winter', '0 18 * * 0', $$select public.lifeos_notify('review')$$);
select cron.schedule('lifeos-review-summer', '0 17 * * 0', $$select public.lifeos_notify('review')$$);
