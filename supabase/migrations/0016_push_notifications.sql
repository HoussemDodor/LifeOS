-- Push notifications (G1 step 3): the 21:30 journal reminder and the morning
-- spiral alarm, sent as web push to the LifeOS home-screen app.

-- VAPID key pair, made by the app on first use (never copied around).
create table push_config (
  id           integer primary key default 1 check (id = 1),
  public_key   text not null,
  private_key  text not null,
  created_at   timestamptz not null default now()
);

create table push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_ok_at    timestamptz,
  fail_count    integer not null default 0
);

-- One row per kind per day: a reminder or alarm goes out at most once a day.
create table notification_log (
  kind     text not null check (kind in ('journal', 'alarm', 'review', 'test')),
  day      date not null,
  sent_at  timestamptz not null default now(),
  detail   jsonb not null default '{}',
  primary key (kind, day)
);

alter table push_config enable row level security;
alter table push_subscriptions enable row level security;
alter table notification_log enable row level security;
grant select, insert, update, delete on push_config, push_subscriptions, notification_log to service_role;
revoke all on push_config, push_subscriptions, notification_log from anon, authenticated;

-- The cron token is a second kind of api token.
alter table api_tokens drop constraint api_tokens_purpose_check;
alter table api_tokens add constraint api_tokens_purpose_check check (purpose in ('apple_health', 'cron'));
