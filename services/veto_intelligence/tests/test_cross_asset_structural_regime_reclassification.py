from decimal import Decimal

from veto_intelligence.cross_asset_structural_regime_reclassification import (
    ReclassificationObservation,
    assess_structural_regime_reclassification,
)


def obs(n: int, windows: int, identity: str, local="0.30", parent="0.28"):
    return [
        ReclassificationObservation(
            observation_id=f"o{i}",
            context_identity=identity,
            independent_window=f"w{i % windows}",
            local_adverse_rate=Decimal(local),
            parent_adverse_rate=Decimal(parent),
            provenance_hash=f"p{i}",
        )
        for i in range(n)
    ]


def test_new_identity_starts_with_zero_evidence_and_no_borrowing():
    r = assess_structural_regime_reclassification(
        [], proposed_context_identity="btc-fomc-thin-v2", old_context_identity="btc-fomc-thin-v1",
        reclassification_provenance_valid=True,
    )
    assert r.state == "NEW_IDENTITY"
    assert r.borrowing_allowed is False
    assert r.execution_multiplier == 0


def test_old_identity_evidence_cannot_be_reused():
    xs = obs(10, 5, "btc-fomc-thin-v1")
    r = assess_structural_regime_reclassification(
        xs, proposed_context_identity="btc-fomc-thin-v2", old_context_identity="btc-fomc-thin-v1",
        reclassification_provenance_valid=True,
    )
    assert r.state == "BLOCKED"


def test_thin_fresh_lineage_is_local_rebuild_only():
    r = assess_structural_regime_reclassification(
        obs(5, 3, "btc-fomc-thin-v2"), proposed_context_identity="btc-fomc-thin-v2",
        old_context_identity="btc-fomc-thin-v1", reclassification_provenance_valid=True,
    )
    assert r.state == "LOCAL_REBUILD"
    assert r.borrowing_allowed is False


def test_local_depth_without_full_compatibility_is_probation():
    r = assess_structural_regime_reclassification(
        obs(12, 5, "btc-fomc-thin-v2"), proposed_context_identity="btc-fomc-thin-v2",
        old_context_identity="btc-fomc-thin-v1", reclassification_provenance_valid=True,
    )
    assert r.state == "COMPATIBILITY_PROBATION"
    assert r.execution_multiplier == Decimal("0.25")


def test_persistent_large_gap_keeps_borrowing_disabled():
    r = assess_structural_regime_reclassification(
        obs(24, 8, "btc-fomc-thin-v2", local="0.70", parent="0.20"),
        proposed_context_identity="btc-fomc-thin-v2", old_context_identity="btc-fomc-thin-v1",
        reclassification_provenance_valid=True,
    )
    assert r.state == "COMPATIBILITY_PROBATION"
    assert r.borrowing_allowed is False


def test_multi_window_compatibility_restores_only_bounded_borrowing():
    r = assess_structural_regime_reclassification(
        obs(24, 8, "btc-fomc-thin-v2", local="0.31", parent="0.27"),
        proposed_context_identity="btc-fomc-thin-v2", old_context_identity="btc-fomc-thin-v1",
        reclassification_provenance_valid=True,
    )
    assert r.state == "BORROWING_RESTORED"
    assert r.borrowing_allowed is True
    assert r.execution_multiplier == Decimal("0.50")


def test_duplicate_provenance_contaminates():
    xs = obs(10, 5, "btc-fomc-thin-v2")
    xs[1] = ReclassificationObservation(
        observation_id="o1", context_identity="btc-fomc-thin-v2", independent_window="w1",
        local_adverse_rate=Decimal("0.3"), parent_adverse_rate=Decimal("0.28"), provenance_hash=xs[0].provenance_hash,
    )
    r = assess_structural_regime_reclassification(
        xs, proposed_context_identity="btc-fomc-thin-v2", old_context_identity="btc-fomc-thin-v1",
        reclassification_provenance_valid=True,
    )
    assert r.state == "CONTAMINATED"
