-- 24/7 paper-only simulated execution scheduler. Do not schedule exchange orders.
create extension if not exists pg_net with schema extensions;
select cron.schedule(
  'veto-paper-lab-minute',
  '* * * * *',
  $body$
  select net.http_post(
    url:='https://iabqsmenoiksrnyoxabz.supabase.co/functions/v1/veto-paper-lab-worker',
    headers:=jsonb_build_object(
      'Content-Type','application/json',
      'x-veto-paper-scheduler',
      (select decrypted_secret from vault.decrypted_secrets
        where name='veto_paper_lab_scheduler' limit 1)
    ),
    body:='{}'::jsonb,
    timeout_milliseconds:=15000
  );
  $body$
);
