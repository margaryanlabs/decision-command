from dataclasses import replace
from datetime import datetime, timedelta, timezone
import json
import asyncio
import pytest

from veto_intelligence.capital_flow_graph import CapitalFlowObservation, CapitalNode
from veto_intelligence.event_risk import MarketEvent, EventSeverity
from veto_intelligence.product_context import WorldObservation, build_product_context, assess_world_risk
from veto_intelligence.user_risk import UserRiskContext, assess_user_risk, proposal_fingerprint
from veto_intelligence.decision_object import TradeProposal, Direction, DecisionState
from veto_intelligence.portfolio_risk import PortfolioState, PortfolioPosition, assess_portfolio_impact
from veto_intelligence.pretrade_engine import analyze_pretrade, PreTradeEvidence
from veto_intelligence.regime import RegimeSnapshot
from test_pretrade_engine import context

NOW=datetime(2026,9,2,tzinfo=timezone.utc)
PROPOSAL=TradeProposal('BTC',Direction.LONG,100,95,110,1000,10000,'1h')

def world():
    event=MarketEvent('internal-event-id','Verified shipping event',NOW,('BTC','BRENT'),'SHIPPING',EventSeverity.HIGH,'Public authority','https://example.com/source',.9,NOW,NOW)
    return WorldObservation(event,24,56,NOW+timedelta(hours=1),('Energy supply exposure',),True)

def flow():
    return CapitalFlowObservation('private-observation-id',CapitalNode.CASH_USD,CapitalNode.GOLD,.5,100,NOW,'approved',90,'private-lineage')

def export(flows=None,events=None):
    return build_product_context(flows=flows or [],world=events or [],now=NOW,public_flow_sources=frozenset({'approved'}))

def user():
    return UserRiskContext('owner',proposal_fingerprint(PROPOSAL),NOW,'private-ledger','policy-v1',True,1,12,0,2,1000,2000)

def pretrade(**kw):
    return analyze_pretrade(proposal=PROPOSAL,admission_context=context(),regime=RegimeSnapshot('TREND',{'TREND':80},{},90,NOW),evidence=PreTradeEvidence({},{},{},{},200,100,90),now=NOW,**kw)

def test_public_export_is_stable_and_omits_private_lineage_and_volume():
    result=export([flow()],[world()])
    assert result==export([flow()],[world()])
    assert result['authority']=='CONTEXT_ONLY'
    assert len(result['capital'])==len(result['world'])==1
    payload=json.dumps(result)
    assert 'private-' not in payload and 'internal-event-id' not in payload and 'amount_usd' not in payload

def test_no_approval_no_publication_and_duplicates_quarantined():
    assert export([replace(flow(),source='unapproved')],[replace(world(),public_distribution_allowed=False)])['world']==[]
    assert export([flow(),flow()])['capital']==[]
    assert export(events=[world(),world()])['world']==[]

@pytest.mark.parametrize('change',[{'quality':float('nan')},{'normalized_impulse':-1},{'quality':69},{'observed_at':NOW+timedelta(seconds=1)},{'observed_at':NOW-timedelta(seconds=301)}])
def test_bad_capital_evidence_is_excluded(change):
    assert export([replace(flow(),**change)])['capital']==[]

def test_world_knowledge_and_expiry_are_respected():
    for event in [replace(world().event,known_at=NOW+timedelta(seconds=1)),replace(world().event,source_reference='https://example.com/?key=secret')]:
        assert export(events=[replace(world(),event=event)])['world']==[]
    assert export(events=[replace(world(),expires_at=NOW)])['world']==[]
    assert export(events=[replace(world(),latitude=91)])['world']==[]

def test_world_bridge_uses_exact_asset_and_blocks_only_verified_risk():
    event=assess_world_risk([world()],asset='BTC',now=NOW)
    assert event.wait_required
    assert not assess_world_risk([world()],asset='ETH',now=NOW).affected
    assert pretrade(event=event).decision==DecisionState.VETO
    assert not assess_world_risk([replace(world(),event=replace(world().event,confidence=.5))],asset='BTC',now=NOW).wait_required

def test_user_gate_optional_and_required_missing_are_distinct():
    assert pretrade().decision==DecisionState.ENTER
    assert pretrade(require_user_risk=True).decision==DecisionState.VETO
    assert pretrade(user_risk=user(),principal_id='owner').decision==DecisionState.ENTER

@pytest.mark.parametrize('changes',[{'owner_id':'other'},{'observed_at':NOW-timedelta(seconds=121)},{'observed_at':NOW+timedelta(seconds=1)},{'complete':False},{'proposal_fingerprint':'wrong'},{'daily_loss_pct':float('nan')},{'trades_today':True},{'proposed_notional_usd':2000}])
def test_user_gate_rejects_unbound_or_invalid_evidence(changes):
    result=assess_user_risk(replace(user(),**changes),principal_id='owner',proposal=PROPOSAL,now=NOW)
    assert result['state']=='UNAVAILABLE'
    assert not result['grants_execution_authority']

@pytest.mark.parametrize('changes',[{'trades_today':12},{'daily_loss_pct':2},{'max_notional_usd':999},{'cooldown_until':NOW+timedelta(minutes=1)}])
def test_user_constraints_block_enter_and_preserve_market_thesis(changes):
    result=pretrade(user_risk=replace(user(),**changes),principal_id='owner')
    assert result.decision==DecisionState.VETO
    assert result.portfolio_effect['market_decision']=='ENTER_LONG'
    assert result.portfolio_effect['user_risk_gate']['state']=='VETO'
    assert 'private-ledger' not in json.dumps(result.to_dict())

def test_gross_concentration_does_not_disappear_with_hedge():
    portfolio=PortfolioState(10000,(PortfolioPosition('BTC','BTC',5000,{}),),2,.6)
    result=assess_portfolio_impact(portfolio,asset='BTC',signed_notional_usd=-5000,factor_exposures={})
    assert result.asset_concentration_before==.5
    assert result.asset_concentration_after==1
    assert result.asset_net_concentration_after==0
    assert result.limit_breached

def test_portfolio_invalid_numeric_data_cannot_pass():
    with pytest.raises(ValueError):
        assess_portfolio_impact(PortfolioState(float('nan'),(),2,.2),asset='BTC',signed_notional_usd=100,factor_exposures={})


@pytest.mark.parametrize('scope,owner',[('PUBLIC_MARKET',None),('VETO_DERIVED',None),('PRIVATE_USER','other')])
def test_user_risk_never_persists_publicly_or_under_another_owner(scope,owner):
    from veto_intelligence.decision_repository import persist_structured_decision
    decision=pretrade(user_risk=user(),principal_id='owner')
    with pytest.raises(ValueError):
        asyncio.run(persist_structured_decision(None,decision,user_id=owner,privacy_scope=scope,feature_snapshot_reference='test'))
