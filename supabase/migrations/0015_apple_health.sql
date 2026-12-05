-- Apple Health (requirement H3). An iPhone Shortcut posts today's totals
-- (steps, weight, calories from MyFitnessPal) to /api/health/ingest.
create table health_days (
  day            date primary key,                 -- Amsterdam calendar date
  steps          integer check (steps between 0 and 200000),
  weight_kg      numeric(5,1) check (weight_kg between 30 and 300),
  calories_kcal  integer check (calories_kcal between 0 and 20000),
  updated_at     timestamptz not null default now()
);

-- Tokens for callers without a session cookie (the Shortcut). Only a SHA-256
-- hash is stored; the token itself is shown once when it's made.
create table api_tokens (
  id            uuid primary key default gen_random_uuid(),
  purpose       text not null check (purpose in ('apple_health')),
  token_hash    text not null unique,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);

alter table health_days enable row level security;
alter table api_tokens enable row level security;

grant select, insert, update, delete on health_days, api_tokens to service_role;
revoke all on health_days, api_tokens from anon, authenticated;
