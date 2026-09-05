-- V111 exists in two historical forms: behavioral fund-risk and institutional fund-risk.
-- Preserve the first contract under an explicit legacy name before the second V111 creates
-- the canonical institutional table.

do $bridge$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='veto' and table_name='fund_risk_snapshots' and column_name='fund_equity_usd'
  ) and not exists (
    select 1 from information_schema.tables
    where table_schema='veto' and table_name='legacy_fund_risk_snapshots_behavioral'
  ) then
    alter table veto.fund_risk_snapshots rename to legacy_fund_risk_snapshots_behavioral;
    if exists (
      select 1 from pg_indexes
      where schemaname='veto' and indexname='fund_risk_snapshots_fund_time_idx'
    ) then
      alter index veto.fund_risk_snapshots_fund_time_idx rename to legacy_fund_risk_snapshots_behavioral_fund_time_idx;
    end if;
  end if;
end $bridge$;
