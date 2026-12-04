begin;
create table public.vc_paper_research_observations (
  symbol text not null check (symbol in ('BTC','ETH','SOL')),
  close_ms bigint not null check (close_ms > 0 and (close_ms + 1) % 300000 = 0),
  entry_ms bigint not null check (entry_ms = close_ms + 300001),
  book_ms bigint not null check (book_ms > 0),
  spread_bps numeric not null check (spread_bps between 0 and 10000),
  regime text not null check (regime in ('UP','DOWN','RANGE')),
  decision text not null check (decision in ('PAPER_LONG','WAIT','VETO')),
  reason text not null check (
    (decision = 'VETO' and reason = 'WIDE_SPREAD' and spread_bps > 12) or
    (spread_bps <= 12 and (
      (decision = 'PAPER_LONG' and reason = 'UP_TREND' and regime = 'UP') or
      (decision = 'WAIT' and ((reason = 'RANGE' and regime = 'RANGE') or (reason = 'DOWN_TREND' and regime = 'DOWN')))
    ))
  ),
  close_price numeric not null check (close_price > 0 and close_price < 'Infinity'::numeric),
  captured_at timestamptz not null default clock_timestamp(),
  entry_price numeric check (entry_price > 0 and entry_price < 'Infinity'::numeric),
  exit_price numeric check (exit_price > 0 and exit_price < 'Infinity'::numeric),
  baseline_bps numeric generated always as (
    round((exit_price / entry_price - 1) * 10000 - 10, 4)
  ) stored,
  filtered_bps numeric generated always as (
    case when exit_price is null then null when decision = 'PAPER_LONG'
      then round((exit_price / entry_price - 1) * 10000 - 10, 4) else 0 end
  ) stored,
  primary key (symbol, close_ms),
  check ((entry_price is null) = (exit_price is null)),
  check (extract(epoch from captured_at) * 1000 >= close_ms + 1),
  check (extract(epoch from captured_at) * 1000 < entry_ms),
  check (book_ms between extract(epoch from captured_at) * 1000 - 20000 and extract(epoch from captured_at) * 1000 + 1500)
);

alter table public.vc_paper_research_observations enable row level security;
revoke all on public.vc_paper_research_observations from public, anon, authenticated, service_role;
grant select on public.vc_paper_research_observations to service_role;
grant insert (symbol,close_ms,entry_ms,book_ms,spread_bps,regime,decision,reason,close_price)
  on public.vc_paper_research_observations to service_role;
grant update (entry_price,exit_price) on public.vc_paper_research_observations to service_role;

create function public.vc_paper_research_settle_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.entry_price is not null or new.entry_price is null or new.exit_price is null
    or extract(epoch from clock_timestamp()) * 1000 < old.entry_ms + 302000 then
    raise exception 'Research settlement is early, incomplete or already finalized';
  end if;
  return new;
end;
$$;
revoke all on function public.vc_paper_research_settle_guard() from public, anon, authenticated;
create trigger vc_paper_research_settle_guard
before update on public.vc_paper_research_observations
for each row execute function public.vc_paper_research_settle_guard();
commit;
