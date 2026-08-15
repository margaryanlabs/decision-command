from veto_intelligence.cross_asset_sequential_peeking_audit import (
    SequentialLookSnapshot,
    audit_sequential_look_provenance,
)


def snap(size: int, snapshot_id: str, prefix: str = "exp"):
    return SequentialLookSnapshot(
        experiment_id=prefix,
        sample_size=size,
        dataset_snapshot_id=snapshot_id,
        episode_ids=tuple(f"e-{i}" for i in range(size)),
    )


def test_clear_nested_prefix():
    a = audit_sequential_look_provenance(
        experiment_id="exp",
        planned_sample_looks=(2, 4),
        snapshots=(snap(2, "s1"), snap(4, "s2")),
    )
    assert a.state == "CLEAR"


def test_unplanned_boundary_is_invalid():
    a = audit_sequential_look_provenance(
        experiment_id="exp",
        planned_sample_looks=(2, 4),
        snapshots=(snap(3, "s1"),),
    )
    assert a.state == "INVALID"


def test_recomputed_snapshot_id_is_invalid():
    a = audit_sequential_look_provenance(
        experiment_id="exp",
        planned_sample_looks=(2, 4),
        snapshots=(snap(2, "same"), snap(4, "same")),
    )
    assert a.state == "INVALID"


def test_removing_prior_episode_is_contaminated():
    first = SequentialLookSnapshot("exp", 2, "s1", ("a", "b"))
    second = SequentialLookSnapshot("exp", 4, "s2", ("a", "c", "d", "e"))
    a = audit_sequential_look_provenance(
        experiment_id="exp",
        planned_sample_looks=(2, 4),
        snapshots=(first, second),
    )
    assert a.state == "CONTAMINATED"


def test_foreign_experiment_snapshot_is_contaminated():
    a = audit_sequential_look_provenance(
        experiment_id="exp",
        planned_sample_looks=(2,),
        snapshots=(snap(2, "s1", prefix="other"),),
    )
    assert a.state == "CONTAMINATED"
