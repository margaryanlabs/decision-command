from decimal import Decimal
from veto_intelligence.cross_asset_venue_calibration_portability import VenueMicrostructure, assess_venue_calibration_portability


def venue(name, spread="1", depth="0.9", fee="4", latency="20", fill="0.9", prov=None):
    return VenueMicrostructure(name, Decimal(spread), Decimal(depth), Decimal(fee), Decimal(latency), Decimal(fill), prov or f"p-{name}")


def test_similar_venue_only_seeds_haircut_prior_without_local_evidence():
    r = assess_venue_calibration_portability(source=venue("Binance"), target=venue("Bybit", spread="1.1", latency="22"), source_slippage_multiplier=Decimal("1.4"), source_impact_multiplier=Decimal("1.5"), upstream_participation_cap=Decimal("0.08"), target_local_observations=5, target_independent_windows=1)
    assert r.state == "PARTIAL_TRANSFER"
    assert r.participation_cap == Decimal("0.01")
    assert Decimal("1") <= r.slippage_multiplier < Decimal("1.4")


def test_dissimilar_venue_requires_local_rebuild():
    r = assess_venue_calibration_portability(source=venue("Binance"), target=venue("OKX", spread="5", depth="0.2", latency="100", fill="0.3"), source_slippage_multiplier=Decimal("1.4"), source_impact_multiplier=Decimal("1.5"), upstream_participation_cap=Decimal("0.08"), target_local_observations=0, target_independent_windows=0)
    assert r.state == "LOCAL_ONLY"
    assert r.participation_cap == 0


def test_local_evidence_moves_to_bounded_probation_not_full_restore():
    r = assess_venue_calibration_portability(source=venue("Binance"), target=venue("Bybit", spread="1.05", latency="21"), source_slippage_multiplier=Decimal("1.3"), source_impact_multiplier=Decimal("1.4"), upstream_participation_cap=Decimal("0.08"), target_local_observations=60, target_independent_windows=6)
    assert r.state == "LOCAL_PROBATION"
    assert r.participation_cap <= Decimal("0.05")


def test_same_venue_transfer_is_blocked():
    r = assess_venue_calibration_portability(source=venue("Binance", prov="a"), target=venue("Binance", prov="b"), source_slippage_multiplier=Decimal("1.2"), source_impact_multiplier=Decimal("1.2"), upstream_participation_cap=Decimal("0.05"), target_local_observations=20, target_independent_windows=3)
    assert r.state == "BLOCKED"


def test_reused_provenance_is_blocked():
    r = assess_venue_calibration_portability(source=venue("Binance", prov="same"), target=venue("Bybit", prov="same"), source_slippage_multiplier=Decimal("1.2"), source_impact_multiplier=Decimal("1.2"), upstream_participation_cap=Decimal("0.05"), target_local_observations=20, target_independent_windows=3)
    assert r.state == "BLOCKED"


def test_portability_never_increases_upstream_cap():
    r = assess_venue_calibration_portability(source=venue("Binance"), target=venue("Bybit", spread="1.01", latency="20.1"), source_slippage_multiplier=Decimal("1.2"), source_impact_multiplier=Decimal("1.2"), upstream_participation_cap=Decimal("0.004"), target_local_observations=60, target_independent_windows=6)
    assert r.participation_cap <= Decimal("0.004")
