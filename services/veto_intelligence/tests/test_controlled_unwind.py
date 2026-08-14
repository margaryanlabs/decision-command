from decimal import Decimal

from veto_intelligence.controlled_unwind import UnwindPosition, build_unwind_plan


def test_no_unwind_when_leverage_is_safe():
    plan = build_unwind_plan(
        equity_usd=Decimal("10000"),
        positions=[UnwindPosition("binance","BTCUSDT","LONG",Decimal("5000"),Decimal("0.20"),Decimal("0.9"),Decimal("0.01"),Decimal("3"))],
        target_effective_leverage=Decimal("1.0"),
    )
    assert plan.complete
    assert plan.instructions == ()


def test_unwind_prioritizes_closest_liquidation():
    positions = [
        UnwindPosition("binance","BTCUSDT","LONG",Decimal("10000"),Decimal("0.025"),Decimal("0.8"),Decimal("0.04"),Decimal("8")),
        UnwindPosition("bybit","ETHUSDT","LONG",Decimal("8000"),Decimal("0.12"),Decimal("0.9"),Decimal("0.02"),Decimal("5")),
    ]
    plan = build_unwind_plan(equity_usd=Decimal("10000"),positions=positions,target_effective_leverage=Decimal("1.2"),emergency=True)
    assert plan.instructions
    assert plan.instructions[0].symbol == "BTCUSDT"
    assert plan.resulting_effective_leverage <= Decimal("1.2")


def test_normal_mode_stages_reductions():
    positions = [
        UnwindPosition("binance","BTCUSDT","LONG",Decimal("12000"),Decimal("0.03"),Decimal("0.7"),Decimal("0.05"),Decimal("10")),
        UnwindPosition("okx","ETH-USDT-SWAP","LONG",Decimal("8000"),Decimal("0.08"),Decimal("0.8"),Decimal("0.03"),Decimal("7")),
    ]
    plan = build_unwind_plan(equity_usd=Decimal("10000"),positions=positions,target_effective_leverage=Decimal("1.0"),emergency=False)
    assert all(i.reduce_fraction <= Decimal("0.50") for i in plan.instructions)
    assert plan.planned_reduction_usd > 0
