-- Schedules /api/cron/marketplace every 5 minutes with pg_cron + pg_net.
-- The URL and secret live in Supabase Vault, never in this file. Create them once:
--   select vault.create_secret('https://<your-domain>', 'marketplace_site_url');
--   select vault.create_secret('<CRON_SECRET>', 'marketplace_cron_secret');
-- To change them later: select vault.update_secret(id, '<new value>') with the id from vault.secrets.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function public.run_marketplace_cron()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  site_url text;
  cron_secret text;
begin
  select decrypted_secret into site_url
  from vault.decrypted_secrets where name = 'marketplace_site_url';
  select decrypted_secret into cron_secret
  from vault.decrypted_secrets where name = 'marketplace_cron_secret';

  if site_url is null or cron_secret is null then
    raise warning 'marketplace cron: missing vault secrets';
    return null;
  end if;

  return net.http_get(
    url := rtrim(site_url, '/') || '/api/cron/marketplace',
    headers := jsonb_build_object('Authorization', 'Bearer ' || cron_secret),
    timeout_milliseconds := 30000
  );
end;
$$;

revoke all on function public.run_marketplace_cron() from public, anon, authenticated;

select cron.schedule(
  'marketplace-maintenance',
  '*/5 * * * *',
  $$select public.run_marketplace_cron()$$
);
