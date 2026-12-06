-- One-off actions from the spending and portfolio reports, which Houssem can
-- turn into a Notion task with one tap (nothing is added without that tap).
--   source 'coach' / 'analyst': picked out of a report by a small extra AI step
--   source 'target': the monthly "move the savings target to savings" task

create table finance_actions (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('coach', 'analyst', 'target')),
  checkin_id uuid references finance_checkins (id) on delete cascade,
  target_id uuid references finance_targets (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  why text,
  kind text not null default 'other' check (kind in ('money', 'other')),
  due date not null,
  notion_page_id text,              -- set once the task exists in Notion
  added_at timestamptz,
  created_at timestamptz not null default now(),
  check ((source = 'target') = (target_id is not null))
);
create index finance_actions_checkin_idx on finance_actions (checkin_id);
-- One savings task per target per payday (NULL target ids never clash).
create unique index finance_actions_target_due_idx on finance_actions (target_id, due);

alter table finance_actions enable row level security;
revoke all on finance_actions from anon, authenticated;
grant select, insert, update, delete on finance_actions to service_role;

-- The extraction step gets its own line in the AI costs.
alter table ai_usage drop constraint ai_usage_feature_check;
alter table ai_usage add constraint ai_usage_feature_check
  check (feature in ('coach', 'analyst', 'coach_chat', 'analyst_chat', 'goal_review', 'goal_chat', 'report_actions'));

-- Whether the actions were picked out of a report yet (null = not tried).
alter table finance_checkins add column actions_status text check (actions_status in ('running', 'done', 'failed'));
alter table finance_checkins add column actions_started_at timestamptz;
