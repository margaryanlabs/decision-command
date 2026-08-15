from decimal import Decimal

from veto_intelligence.counterfactual_replay import CounterfactualScenario, replay_counterfactuals
from veto_intelligence.shadow_execution import BookLevel, BookSnapshot


def _book() -> BookSnapshot:
    return BookSnapshot(
        bids=(BookLevel(Decimal('99.9'), Decimal('100')) ,),
        asks=(BookLevel(Decimal('100.1'), Decimal('100')) ,),
    )


def test_no_trade_can_be_best_after_bad_trade():
    scenarios = (
        CounterfactualScenario('actual','ACTUAL','BUY',Decimal('1'),Decimal('99'),Decimal('103'),Decimal('4')),
        CounterfactualScenario('no_trade','NO_TRADE','BUY',Decimal('0'),Decimal('1'),Decimal('2'),Decimal('0')),
    )
    out = replay_counterfactuals(
        actual_name='actual', entry_book=_book(), future_prices=(Decimal('98.5'),), time_exit_price=None, scenarios=scenarios,
    )
    assert out.best_scenario == 'no_trade'
    assert out.decision_regret_usd > 0


def test_smaller_size_reduces_absolute_loss():
    scenarios = (
        CounterfactualScenario('actual','ACTUAL','BUY',Decimal('2'),Decimal('99'),Decimal('103'),Decimal('4')),
        CounterfactualScenario('half','SIZE','BUY',Decimal('1'),Decimal('99'),Decimal('103'),Decimal('4')),
    )
    out = replay_counterfactuals(
        actual_name='actual', entry_book=_book(), future_prices=(Decimal('98.5'),), time_exit_price=None, scenarios=scenarios,
    )
    by_name = {x.name: x for x in out.outcomes}
    assert by_name['half'].net_pnl_usd > by_name['actual'].net_pnl_usd


def test_uses_same_post_entry_path_for_stop_target_alternative():
    scenarios = (
        CounterfactualScenario('actual','ACTUAL','BUY',Decimal('1'),Decimal('99'),Decimal('103'),Decimal('4')),
        CounterfactualScenario('tighter_target','STOP_TARGET','BUY',Decimal('1'),Decimal('99'),Decimal('101'),Decimal('4')),
    )
    out = replay_counterfactuals(
        actual_name='actual', entry_book=_book(), future_prices=(Decimal('101.2'), Decimal('102')), time_exit_price=Decimal('102'), scenarios=scenarios,
    )
    by_name = {x.name: x for x in out.outcomes}
    assert by_name['tighter_target'].exit_reason == 'TARGET'
