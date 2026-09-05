-- Preserve the earlier behavioral fund account/position schema before V175 introduces
-- the observed-capital governor tables under the canonical names.

do $bridge$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='veto' and table_name='fund_accounts' and column_name='display_name'
  ) and to_regclass('veto.legacy_fund_accounts_behavioral') is null then
    alter table veto.fund_accounts rename to legacy_fund_accounts_behavioral;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema='veto' and table_name='fund_positions' and column_name='factor_exposures'
  ) and to_regclass('veto.legacy_fund_positions_behavioral') is null then
    alter table veto.fund_positions rename to legacy_fund_positions_behavioral;
  end if;
end $bridge$;
