from veto_intelligence.cross_asset_canary_assignment_audit import (
    AssignmentRecord,
    AssignmentState,
    audit_canary_assignment,
)


def _records():
    rows = []
    for i in range(6):
        rows.append(AssignmentRecord(f"c-{i}", f"w-{i}", "CONTROL", f"h-c-{i}", True))
        rows.append(AssignmentRecord(f"n-{i}", f"w-{i}", "CANARY", f"h-n-{i}", True))
    return rows


def test_valid_preregistered_assignment():
    assert audit_canary_assignment(_records()).state == AssignmentState.VALID


def test_post_outcome_assignment_is_contaminated():
    rows = _records()
    rows[0] = AssignmentRecord("c-0", "w-0", "CONTROL", "h-c-0", False)
    assert audit_canary_assignment(rows).state == AssignmentState.CONTAMINATED


def test_missing_assignment_hash_is_contaminated():
    rows = _records()
    rows[0] = AssignmentRecord("c-0", "w-0", "CONTROL", "", True)
    assert audit_canary_assignment(rows).state == AssignmentState.CONTAMINATED


def test_unpaired_assignment_is_insufficient():
    rows = [r for r in _records() if r.assigned_cohort == "CONTROL"]
    assert audit_canary_assignment(rows).state == AssignmentState.INSUFFICIENT
