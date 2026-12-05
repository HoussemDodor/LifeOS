-- Scheduler for notifications: pg_cron calls LifeOS /api/cron/notify.
-- Each slot runs twice, an hour apart in UTC, so one lands on the right
-- Amsterdam time in winter and in summer; the route ignores the other.
--   morning 10:00 Amsterdam = 09:00 UTC (winter) / 08:00 UTC (summer)
--   evening 21:30 Amsterdam = 20:30 UTC (winter) / 19:30 UTC (summer)
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- The token the cron jobs send. Made here, inside the database: the plain
-- token lives only in Vault, LifeOS keeps only its SHA-256 hash.
do $$
declare
  t text := 'lifeos_cron_' || translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
begin
  update api_tokens set revoked_at = now() where purpose = 'cron' and revoked_at is null;
  insert into api_tokens (purpose, token_hash) values ('cron', encode(extensions.digest(t, 'sha256'), 'hex'));
  if exists (select 1 from vault.secrets where name = 'lifeos_cron_token') then
    perform vault.update_secret((select id from vault.secrets where name = 'lifeos_cron_token'), t);
  else
    perform vault.create_secret(t, 'lifeos_cron_token', 'Bearer token pg_cron sends to LifeOS /api/cron/notify');
  end if;
end $$;

create or replace function public.lifeos_notify(slot text) returns void
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://houssem.dodor.nl/api/cron/notify?slot=' || slot,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'lifeos_cron_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$;
revoke all on function public.lifeos_notify(text) from public, anon, authenticated;

select cron.schedule('lifeos-morning-winter', '0 9 * * *', $$select public.lifeos_notify('morning')$$);
select cron.schedule('lifeos-morning-summer', '0 8 * * *', $$select public.lifeos_notify('morning')$$);
select cron.schedule('lifeos-evening-winter', '30 20 * * *', $$select public.lifeos_notify('evening')$$);
select cron.schedule('lifeos-evening-summer', '30 19 * * *', $$select public.lifeos_notify('evening')$$);
