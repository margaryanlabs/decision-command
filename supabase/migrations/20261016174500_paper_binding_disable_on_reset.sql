-- When the owner creates a new immutable PAPER epoch or archives one,
-- retire the old binding BEFORE its portfolio becomes inactive.
-- The binding validation trigger requires the referenced portfolio to still
-- be ACTIVE; an AFTER trigger would fail and roll back legitimate resets.
-- Never auto-bind a new epoch, clear a kill switch or authorize real execution.
create or replace function veto.paper_autonomy_disable_on_epoch_retirement()
returns trigger language plpgsql security definer set search_path=''
as $fn$
begin
  if old.status='ACTIVE' and new.status in ('RESET','ARCHIVED')
    and old.status is distinct from new.status then
    update veto.paper_autonomy_binding b
       set enabled=false
     where b.singleton=true
       and b.paper_portfolio_id=old.paper_portfolio_id
       and b.owner_user_id=old.owner_user_id
       and b.enabled=true;
  end if;
  return new;
end;
$fn$;
revoke all on function veto.paper_autonomy_disable_on_epoch_retirement()
 from public,anon,authenticated,service_role;

drop trigger if exists paper_autonomy_retire_binding_on_epoch_change
  on veto.paper_portfolios;
create trigger paper_autonomy_retire_binding_on_epoch_change
 before update of status on veto.paper_portfolios
 for each row
 when (old.status='ACTIVE' and new.status in ('RESET','ARCHIVED'))
 execute function veto.paper_autonomy_disable_on_epoch_retirement();
