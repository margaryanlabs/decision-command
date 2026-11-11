-- VETO Charts paper-only scheduler verification and public-feed worker cadence.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
select vault.create_secret(
  encode(extensions.gen_random_bytes(48),'hex'),
  'veto_charts_paper_scheduler',
  'Random server-only access token for minute paper strategy worker')
where not exists (select 1 from vault.decrypted_secrets
  where name='veto_charts_paper_scheduler');

create or replace function public.veto_chart_paper_scheduler_ok(p_token text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_token is not null and char_length(p_token)>=60 and exists(
   select 1 from vault.decrypted_secrets
   where name='veto_charts_paper_scheduler'
   and decrypted_secret=p_token
 )
$$;
revoke all on function public.veto_chart_paper_scheduler_ok(text) from public,anon,authenticated;
grant execute on function public.veto_chart_paper_scheduler_ok(text) to service_role;

-- pg_net call uses an encrypted DB Vault token. It is NOT embedded in source.
select cron.schedule(
 'veto-charts-forward-paper-minute',
 '* * * * *',
 $job$
 select net.http_post(
   url:='https://zomtqhwbkzvgbaxfzxvs.supabase.co/functions/v1/veto-chart-paper-worker',
   headers:=jsonb_build_object(
    'Content-Type','application/json',
    'x-veto-paper-scheduler',
     (select decrypted_secret from vault.decrypted_secrets
      where name='veto_charts_paper_scheduler' limit 1)
   ),
   body:='{}'::jsonb,
   timeout_milliseconds:=18000
 );
 $job$
);
