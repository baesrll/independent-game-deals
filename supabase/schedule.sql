-- Run once in the Supabase SQL editor to sync Steam every 6 hours.
-- Replace both placeholders. The secret is stored in Vault, not in the job definition.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('LONG_RANDOM_SECRET', 'sync_secret');

select cron.schedule('sync-steam', '17 */6 * * *', $$
  select net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/sync-steam',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')
    ),
    timeout_milliseconds := 60000
  );
$$);
