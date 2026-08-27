from services.veto_intelligence.veto_intelligence.due_diligence_pack import (
    EvidenceSection,
    REQUIRED_SECTIONS,
    build_due_diligence_pack,
)


def section(key: str, status: str = "VERIFIED") -> EvidenceSection:
    return EvidenceSection(key, status, f"{key} summary", {"ok": status == "VERIFIED"})


def test_missing_required_section_keeps_pack_incomplete():
    rows = [section(key) for key in REQUIRED_SECTIONS[:-1]]
    pack = build_due_diligence_pack("model-v1", rows)
    assert pack.readiness == "INCOMPLETE"
    assert pack.completeness_pct < 100
    assert any("shadow_governance" in gap for gap in pack.critical_gaps)


def test_partial_section_is_reviewable_not_ready():
    rows = [section(key) for key in REQUIRED_SECTIONS]
    rows[-1] = section(REQUIRED_SECTIONS[-1], "PARTIAL")
    pack = build_due_diligence_pack("model-v1", rows)
    assert pack.readiness == "REVIEWABLE"
    assert pack.completeness_pct < 100


def test_all_verified_sections_are_ready_for_diligence():
    pack = build_due_diligence_pack("model-v1", [section(key) for key in REQUIRED_SECTIONS])
    assert pack.readiness == "READY_FOR_DILIGENCE"
    assert pack.completeness_pct == 100.0
    assert pack.critical_gaps == ()
