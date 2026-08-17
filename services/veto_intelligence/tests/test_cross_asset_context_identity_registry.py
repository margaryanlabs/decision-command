from veto_intelligence.cross_asset_context_identity_registry import ContextIdentity, late_event_allowed, validate_context_identity_registry


def ident(i, state, parent=None, transition="ROOT", key="BTC|BINANCE|FOMC|THIN|US", prov=None):
    return ContextIdentity(i, key, state, parent, transition, "test", prov or f"p-{i}")


def test_single_root_active_identity_is_valid():
    r = validate_context_identity_registry([ident("v1", "ACTIVE")], exact_context_key="BTC|BINANCE|FOMC|THIN|US")
    assert r.state == "VALID"
    assert r.active_identity_id == "v1"
    assert r.lineage_depth == 1


def test_reclassification_requires_old_identity_deprecated():
    xs = [ident("v1", "DEPRECATED"), ident("v2", "ACTIVE", "v1", "RECLASSIFY")]
    r = validate_context_identity_registry(xs, exact_context_key="BTC|BINANCE|FOMC|THIN|US")
    assert r.state == "VALID"
    assert r.active_identity_id == "v2"
    assert r.lineage_depth == 2


def test_two_active_identities_for_same_exact_context_conflict():
    xs = [ident("v1", "ACTIVE"), ident("v2", "ACTIVE", "v1", "RECLASSIFY")]
    assert validate_context_identity_registry(xs, exact_context_key="BTC|BINANCE|FOMC|THIN|US").state == "CONFLICT"


def test_missing_parent_conflicts():
    xs = [ident("v2", "ACTIVE", "missing", "RECLASSIFY")]
    assert validate_context_identity_registry(xs, exact_context_key="BTC|BINANCE|FOMC|THIN|US").state == "CONFLICT"


def test_duplicate_provenance_contaminates():
    xs = [ident("v1", "DEPRECATED", prov="same"), ident("v2", "ACTIVE", "v1", "RECLASSIFY", prov="same")]
    assert validate_context_identity_registry(xs, exact_context_key="BTC|BINANCE|FOMC|THIN|US").state == "CONTAMINATED"


def test_late_events_rejected_for_deprecated_identity():
    xs = [ident("v1", "DEPRECATED"), ident("v2", "ACTIVE", "v1", "RECLASSIFY")]
    assert late_event_allowed("v1", xs) is False
    assert late_event_allowed("v2", xs) is True
