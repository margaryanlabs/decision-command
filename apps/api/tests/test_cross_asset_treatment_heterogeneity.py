from apps.api.veto.cross_asset_treatment_heterogeneity import (
    PortabilityState,
    TreatmentSlice,
    assess_treatment_portability,
    portability_allocation_cap,
)


def _slice(idx: int, effect: float, *, critical: bool = False, prov: str | None = None):
    return TreatmentSlice(
        slice_id=f"s{idx}",
        event_type="FOMC" if critical else "NORMAL",
        volatility="HIGH" if critical else "NORMAL",
        liquidity="THIN" if critical else "DEEP",
        session="US",
        effect_bps=effect,
        sample_size=40,
        independent_windows=4,
        critical=critical,
        provenance_hash=prov or f"p{idx}",
    )


def test_portable_across_contexts():
    result = assess_treatment_portability([
        _slice(1, 0.8, critical=True),
        _slice(2, 0.7),
        _slice(3, 0.6),
        _slice(4, 0.9),
    ])
    assert result.state == PortabilityState.PORTABLE
    assert result.critical_slice_pass_fraction == 1.0
    assert portability_allocation_cap(0.05, result) == 0.05


def test_average_winner_cannot_hide_critical_context_loss():
    result = assess_treatment_portability([
        _slice(1, -0.2, critical=True),
        _slice(2, 1.8),
        _slice(3, 1.4),
        _slice(4, 1.1),
    ])
    assert result.average_effect_bps > 0
    assert result.state == PortabilityState.NON_PORTABLE
    assert portability_allocation_cap(0.05, result) == 0.0


def test_fragile_portability_only_haircuts_risk():
    result = assess_treatment_portability([
        _slice(1, 0.2, critical=True),
        _slice(2, 0.3),
        _slice(3, 0.1),
    ])
    assert result.state == PortabilityState.FRAGILE
    assert portability_allocation_cap(0.04, result) == 0.01


def test_missing_critical_slice_fails_closed():
    result = assess_treatment_portability([
        _slice(1, 0.8),
        _slice(2, 0.7),
        _slice(3, 0.6),
    ])
    assert result.state == PortabilityState.INSUFFICIENT


def test_reused_provenance_is_contaminated():
    result = assess_treatment_portability([
        _slice(1, 0.8, critical=True, prov="same"),
        _slice(2, 0.8, prov="same"),
        _slice(3, 0.8),
    ])
    assert result.state == PortabilityState.CONTAMINATED


def test_thin_context_evidence_is_insufficient():
    thin = _slice(1, 0.8, critical=True)
    thin = TreatmentSlice(**{**thin.__dict__, "sample_size": 5})
    result = assess_treatment_portability([thin, _slice(2, 0.8), _slice(3, 0.8)])
    assert result.state == PortabilityState.INSUFFICIENT
