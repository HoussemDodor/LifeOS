-- Goals & journal (requirement G1). Yearly goals (one per area), a target per
-- 12-week cycle, lead measures you tick per week or month, and an evening journal.
-- Cycles themselves are computed in code (cycle 1 starts Mon 4 Jan 2027, 13 weeks each).

create table goals (
  id           uuid primary key default gen_random_uuid(),
  area         text not null check (area in ('health', 'money', 'relationships', 'career')),
  title        text not null check (length(trim(title)) between 1 and 120),
  why          text not null default '' check (length(why) <= 1000),
  evidence     text not null default '' check (length(evidence) <= 500),  -- how you'll know
  due          date not null,
  target_value numeric(12,2),                -- for progress LifeOS can compute (e.g. 40000 eur, 95 kg)
  target_unit  text check (target_unit in ('eur', 'kg')),
  status       text not null default 'draft' check (status in ('draft', 'active', 'done', 'dropped')),
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  approved_at  timestamptz
);
-- One open goal per area.
create unique index goals_one_per_area on goals (area) where status in ('draft', 'active');

create table goal_cycle_targets (
  goal_id  uuid not null references goals(id) on delete cascade,
  cycle    integer not null check (cycle between 1 and 8),
  target   text not null check (length(trim(target)) between 1 and 200),
  primary key (goal_id, cycle)
);

-- Lead measures: what you do every week or month. "source" says whether LifeOS
-- fills it in (hevy_plan, invested_month) or you tick it (manual; calories and
-- steps stay manual until Apple Health is connected).
create table goal_measures (
  id           uuid primary key default gen_random_uuid(),
  goal_id      uuid not null references goals(id) on delete cascade,
  name         text not null check (length(trim(name)) between 1 and 120),
  cadence      text not null default 'week' check (cadence in ('week', 'month')),
  source       text not null default 'manual' check (source in ('manual', 'hevy_plan', 'invested_month', 'calories', 'steps')),
  amount       numeric(12,2),                -- e.g. 1200 for invested_month
  from_cycle   integer not null default 1,
  to_cycle     integer,
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  archived_at  timestamptz
);
create index goal_measures_goal on goal_measures (goal_id);

-- A ticked manual measure: period = Monday of the week, or the 1st of the month.
create table goal_checks (
  measure_id  uuid not null references goal_measures(id) on delete cascade,
  period      date not null,
  primary key (measure_id, period)
);

create table journal_entries (
  day         date primary key,              -- Amsterdam calendar date
  mood        smallint check (mood between 1 and 5),
  energy      smallint check (energy between 1 and 5),
  win         text not null default '' check (length(win) <= 500),
  obstacle    text not null default '' check (length(obstacle) <= 500),
  note        text not null default '' check (length(note) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table goals enable row level security;
alter table goal_cycle_targets enable row level security;
alter table goal_measures enable row level security;
alter table goal_checks enable row level security;
alter table journal_entries enable row level security;

grant select, insert, update, delete on goals, goal_cycle_targets, goal_measures, goal_checks, journal_entries to service_role;
revoke all on goals, goal_cycle_targets, goal_measures, goal_checks, journal_entries from anon, authenticated;
