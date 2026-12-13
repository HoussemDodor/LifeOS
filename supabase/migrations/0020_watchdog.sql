-- Failure alerts: an hourly watchdog (pg_cron -> /api/cron/notify?slot=watch)
-- checks that the brief arrived, the scheduled calls worked, Apple Health data
-- keeps coming and the AI budget isn't used up. Open problems live here until
-- they're gone; Today shows them and each one is pushed once when it opens.
create table watch_alerts (
  key          text primary key,                 -- e.g. 'brief:2026-12-13', 'reminders', 'health'
  title        text not null,
  body         text not null,
  href         text,
  opened_at    timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at  timestamptz,
  pushed_at    timestamptz
);
alter table watch_alerts enable row level security;
grant select, insert, update, delete on watch_alerts to service_role;
revoke all on watch_alerts from anon, authenticated;

-- Scheduled calls that went wrong since a moment: a cron run that errored, or a
-- call to LifeOS that got no 2xx answer (pg_net keeps answers about 6 hours),
-- plus daily/weekly jobs that haven't run at all when they should have.
create or replace function public.lifeos_cron_problems(since timestamptz)
returns table (what text, at timestamptz)
language sql security definer set search_path = '' as $$
  select 'job ' || j.jobname || ' failed: ' || left(coalesce(d.return_message, d.status), 120), d.start_time
  from cron.job_run_details d join cron.job j using (jobid)
  where j.jobname like 'lifeos-%' and d.start_time > since and d.status not in ('succeeded', 'running', 'starting')
  union all
  select 'LifeOS answered ' || coalesce(r.status_code::text, 'nothing')
         || case when r.timed_out then ' (timed out)' else '' end
         || coalesce(': ' || left(r.error_msg, 120), ''), r.created
  from net._http_response r
  where r.created > since
    and (r.timed_out or r.error_msg is not null or r.status_code is null or r.status_code not between 200 and 299)
  union all
  select 'job ' || j.jobname || ' has not run since ' || coalesce(to_char(max(d.start_time), 'YYYY-MM-DD HH24:MI') || ' UTC', 'it was made'), now()
  from cron.job j left join cron.job_run_details d using (jobid)
  where j.jobname like 'lifeos-%' and j.jobname <> 'lifeos-watch' and j.active
  group by j.jobname, j.schedule
  having coalesce(max(d.start_time), '-infinity') < now() - case when j.schedule like '% 0' then interval '8 days' else interval '26 hours' end
$$;
revoke all on function public.lifeos_cron_problems(timestamptz) from public, anon, authenticated;
grant execute on function public.lifeos_cron_problems(timestamptz) to service_role;

select cron.schedule('lifeos-watch', '7 * * * *', $$select public.lifeos_notify('watch')$$);
