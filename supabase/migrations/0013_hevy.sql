-- Hevy workouts (requirement H2). LifeOS copies workouts from the Hevy API
-- (on open and when Hevy's webhook fires) so Health and Today read them fast.
create table hevy_workouts (
  id             text primary key,            -- Hevy workout id
  title          text not null,
  day            date not null,               -- Amsterdam calendar date of start_time
  start_time     timestamptz not null,
  end_time       timestamptz,
  volume_kg      numeric(10,1) not null default 0, -- sum of weight x reps, warm-ups excluded
  set_count      integer not null default 0,
  exercises      jsonb not null default '[]', -- [{ title, sets, best: { weight_kg, reps } }]
  updated_at     timestamptz not null,        -- Hevy's updated_at
  notion_ticked  boolean not null default false, -- LifeOS already tried to tick that day's Train task
  synced_at      timestamptz not null default now()
);
create index hevy_workouts_day on hevy_workouts (day desc);

-- One row: where the incremental sync left off.
create table hevy_sync (
  id          integer primary key default 1 check (id = 1),
  cursor_at   timestamptz,                    -- events since this moment are not yet applied; null = full sync needed
  synced_at   timestamptz,
  last_error  text
);

alter table hevy_workouts enable row level security;
alter table hevy_sync enable row level security;

grant select, insert, update, delete on hevy_workouts, hevy_sync to service_role;
revoke all on hevy_workouts, hevy_sync from anon, authenticated;
