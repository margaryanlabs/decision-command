from decimal import Decimal

from veto_intelligence.cross_asset_conditional_admission import ConditionalResidualAdmissionDecision
from veto_intelligence.cross_asset_conditional_edge_guard import assess_conditional_residual_edge
from veto_intelligence.cross_asset_conditional_residuals import ConditionalResidualDistribution, ResidualCondition
from veto_intelligence.cross_asset_context_retirement import assess_context_retirement
from veto_intelligence.cross_asset_context_retirement_gate import apply_context_retirement_gate
from veto_intelligence.cross_asset_rebirth_provenance import RebirthEvidenceEpisode, assess_rebirth_provenance
from veto_intelligence.cross_asset_rebirth_provenance_gate import apply_rebirth_provenance_gate
from veto_intelligence.cross_asset_residual_distribution import ResidualMoveDistribution
from veto_intelligence.cross_asset_slice_reliability import assess_slice_reliability
from veto_intelligence.cross_asset_slice_reliability_gate import apply_slice_reliability_gate
from veto_intelligence.cross_asset_slice_recovery import assess_slice_recovery
from veto_intelligence.cross_asset_slice_recovery_gate import apply_slice_recovery_gate
from veto_intelligence.cross_asset_slice_relapse_guard import assess_slice_relapse


def conditional(scope: str, *, p10="1", p50="5", cont="0.72", rev="0.10", conf="0.80"):
    dist = ResidualMoveDistribution(
        "BTC", "ETH", 60, Decimal(p10), Decimal(p50), Decimal("9"), Decimal(p50),
        Decimal(cont), Decimal(rev), Decimal("2"), Decimal(conf)
    )
    depth = {"EXACT": 0, "DROP_IMPULSE": 1, "DROP_SESSION_IMPULSE": 2,
             "DROP_LIQUIDITY_SESSION_IMPULSE": 3, "EVENT_ONLY": 4, "GLOBAL_BACKOFF": 5}[scope]
    return ConditionalResidualDistribution(
        "BTC", "ETH", ResidualCondition("FOMC", "HIGH", "THIN", "US", "LARGE"),
        scope, 30 if scope == "EXACT" else 4, 60, depth, Decimal("1"), dist, "test"
    )


def dist(n, p50, cont, rev, conf="0.85"):
    return ResidualMoveDistribution(
        "BTC", "ETH", n, Decimal("1"), Decimal(p50), Decimal("9"), Decimal(p50),
        Decimal(cont), Decimal(rev), Decimal("2"), Decimal(conf)
    )


def test_exact_slice_can_be_robust_at_normal_thresholds():
    decision = assess_conditional_residual_edge(conditional("EXACT"), execution_cost_bps=Decimal("2"))
    assert decision.state == "ROBUST"


def test_event_only_requires_stronger_edge_than_exact():
    exact = assess_conditional_residual_edge(conditional("EXACT", p50="4.5", cont="0.68", rev="0.18"), execution_cost_bps=Decimal("2"))
    event_only = assess_conditional_residual_edge(conditional("EVENT_ONLY", p50="4.5", cont="0.68", rev="0.18"), execution_cost_bps=Decimal("2"))
    assert exact.state in {"ROBUST", "THIN"}
    assert event_only.state == "THIN"


def test_deep_backoff_high_reversal_is_not_robust():
    decision = assess_conditional_residual_edge(
        conditional("DROP_LIQUIDITY_SESSION_IMPULSE", p50="6", cont="0.70", rev="0.30"),
        execution_cost_bps=Decimal("2"),
    )
    assert decision.state == "THIN"


def test_global_backoff_is_insufficient_even_with_pretty_distribution():
    decision = assess_conditional_residual_edge(
        conditional("GLOBAL_BACKOFF", p10="3", p50="10", cont="0.90", rev="0.02", conf="0.95"),
        execution_cost_bps=Decimal("1"),
    )
    assert decision.state == "INSUFFICIENT"
    assert decision.size_multiplier == 0


def test_stable_slice_preserves_allow():
    r = assess_slice_reliability(dist(80, "6", "0.72", "0.10"), dist(20, "5.5", "0.70", "0.12"))
    assert r.state == "STABLE"
    out = apply_slice_reliability_gate(
        ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.8"), Decimal("1"), "EXACT", "ok"), r
    )
    assert out.action == "ALLOW"
    assert out.size_multiplier == Decimal("0.8")


def test_watch_slice_reduces_and_decayed_slice_blocks():
    watch = assess_slice_reliability(dist(80, "6", "0.72", "0.10"), dist(20, "3.5", "0.61", "0.18"))
    assert watch.state == "WATCH"
    reduced = apply_slice_reliability_gate(
        ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.8"), Decimal("1"), "EXACT", "ok"), watch
    )
    assert reduced.action == "REDUCE"
    assert reduced.size_multiplier == Decimal("0.25")

    decayed = assess_slice_reliability(dist(80, "6", "0.72", "0.10"), dist(20, "1.5", "0.40", "0.38"))
    assert decayed.state == "DECAYED"
    blocked = apply_slice_reliability_gate(
        ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.8"), Decimal("1"), "EXACT", "ok"), decayed
    )
    assert blocked.action == "NO_TRADE"
    assert blocked.size_multiplier == 0


def test_insufficient_recent_slice_evidence_fails_closed():
    r = assess_slice_reliability(dist(80, "6", "0.72", "0.10"), dist(5, "6", "0.72", "0.10"))
    assert r.state == "INSUFFICIENT"


def test_recovery_requires_fresh_sample_posterior_and_holdout():
    baseline = dist(100, "6", "0.72", "0.10")
    too_small = assess_slice_recovery(baseline, dist(8, "7", "0.80", "0.05"), posterior_alive=Decimal("0.95"), holdout_passed=True)
    assert too_small.state == "INSUFFICIENT"

    recovering = assess_slice_recovery(baseline, dist(50, "5", "0.75", "0.12"), posterior_alive=Decimal("0.90"), holdout_passed=False)
    assert recovering.state == "RECOVERING"
    staged = apply_slice_recovery_gate(
        ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.8"), Decimal("1"), "EXACT", "ok"), recovering
    )
    assert staged.action == "REDUCE"
    assert staged.size_multiplier == Decimal("0.25")

    restored = assess_slice_recovery(baseline, dist(55, "5.2", "0.78", "0.12"), posterior_alive=Decimal("0.90"), holdout_passed=True)
    assert restored.state == "RESTORED"
    final = apply_slice_recovery_gate(
        ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.8"), Decimal("1"), "EXACT", "ok"), restored
    )
    assert final.action == "ALLOW"
    assert final.size_multiplier == Decimal("0.8")


def test_chronic_context_is_retired_after_repeated_recovery_failures():
    relapse = assess_slice_relapse(
        relapse_count=3,
        current_posterior_alive=Decimal("0.30"),
        p50_retention=Decimal("0.20"),
        reversal_probability=Decimal("0.45"),
    )
    assert relapse.state == "CHRONIC"
    retirement = assess_context_retirement(relapse, recovery_failure_count=3, current_lineage_id="policy-v1")
    assert retirement.state == "RETIRED"
    assert retirement.tombstoned is True
    assert retirement.retired_lineage_id == "policy-v1"


def test_tombstoned_lineage_cannot_reactivate_itself():
    relapse = assess_slice_relapse(
        relapse_count=0,
        current_posterior_alive=Decimal("0.95"),
        p50_retention=Decimal("1.0"),
        reversal_probability=Decimal("0.05"),
    )
    retirement = assess_context_retirement(
        relapse,
        recovery_failure_count=0,
        current_lineage_id="policy-v1",
        tombstoned_lineage_id="policy-v1",
        challenger_lineage_id="policy-v1",
        fresh_research_samples=500,
        independent_holdout_windows=10,
        posterior_alive=Decimal("0.99"),
        holdout_passed=True,
        research_approved=True,
    )
    assert retirement.state == "RETIRED"
    assert retirement.size_multiplier == 0


def test_new_lineage_requires_full_rebirth_evidence_and_starts_small():
    relapse = assess_slice_relapse(
        relapse_count=0,
        current_posterior_alive=Decimal("0.95"),
        p50_retention=Decimal("1.0"),
        reversal_probability=Decimal("0.05"),
    )
    research_only = assess_context_retirement(
        relapse,
        recovery_failure_count=0,
        current_lineage_id="policy-v1",
        tombstoned_lineage_id="policy-v1",
        challenger_lineage_id="policy-v2",
        fresh_research_samples=90,
        independent_holdout_windows=3,
        posterior_alive=Decimal("0.95"),
        holdout_passed=True,
        research_approved=True,
    )
    assert research_only.state == "RESEARCH_ONLY"

    reborn = assess_context_retirement(
        relapse,
        recovery_failure_count=0,
        current_lineage_id="policy-v1",
        tombstoned_lineage_id="policy-v1",
        challenger_lineage_id="policy-v2",
        fresh_research_samples=120,
        independent_holdout_windows=4,
        posterior_alive=Decimal("0.94"),
        holdout_passed=True,
        research_approved=True,
    )
    assert reborn.state == "REBORN_SHADOW"
    gated = apply_context_retirement_gate(
        ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.80"), Decimal("1"), "EXACT", "ok"), reborn
    )
    assert gated.action == "REDUCE"
    assert gated.size_multiplier == Decimal("0.10")


def test_rebirth_provenance_blocks_old_or_duplicate_evidence():
    contaminated = [
        RebirthEvidenceEpisode("e1", "policy-v2", "w1", True, True),
        RebirthEvidenceEpisode("e1", "policy-v2", "w1", True, True),
        RebirthEvidenceEpisode("e2", "policy-v1", "w2", True, True),
    ]
    result = assess_rebirth_provenance(
        contaminated, retired_lineage_id="policy-v1", candidate_lineage_id="policy-v2", min_fresh_samples=1, min_holdout_windows=1
    )
    assert result.state == "CONTAMINATED"
    assert result.duplicate_episode_ids == 1


def test_clean_successor_provenance_allows_only_bounded_rebirth():
    episodes = [
        RebirthEvidenceEpisode(f"e{i}", "policy-v2", f"w{i % 4}", True, i % 4 < 3)
        for i in range(120)
    ]
    provenance = assess_rebirth_provenance(
        episodes, retired_lineage_id="policy-v1", candidate_lineage_id="policy-v2"
    )
    assert provenance.state == "CLEAR"

    relapse = assess_slice_relapse(
        relapse_count=0,
        current_posterior_alive=Decimal("0.95"),
        p50_retention=Decimal("1"),
        reversal_probability=Decimal("0.05"),
    )
    reborn = assess_context_retirement(
        relapse,
        recovery_failure_count=0,
        current_lineage_id="policy-v1",
        tombstoned_lineage_id="policy-v1",
        challenger_lineage_id="policy-v2",
        fresh_research_samples=120,
        independent_holdout_windows=4,
        posterior_alive=Decimal("0.94"),
        holdout_passed=True,
        research_approved=True,
    )
    gate = apply_rebirth_provenance_gate(reborn, provenance)
    assert gate.action == "ALLOW_REBIRTH"
    assert gate.size_multiplier == Decimal("0.10")
