from veto_intelligence.incident_lifecycle import auxiliary_incident_identity, auxiliary_recovery


def test_persistence_failures_coalesce_across_exception_text():
    timeout=auxiliary_incident_identity("raw-store","auxiliary batch persistence failed: WriteTimeout")
    status=auxiliary_incident_identity("raw-store","auxiliary batch persistence failed: HTTPStatusError")

    assert timeout.incident_class == "PERSISTENCE_FAILURE"
    assert timeout.incident_key == status.incident_key


def test_sequence_gap_identity_keeps_the_affected_asset():
    identity=auxiliary_incident_identity(
        "okx","order_book_update quality flags: SEQUENCE_GAP [asset=BTC]"
    )

    assert identity.incident_class == "SEQUENCE_GAP"
    assert identity.segment == "BTC"
    assert identity.incident_key.endswith(":btc")


def test_snapshot_recovery_targets_only_recovered_segments():
    recovery=auxiliary_recovery("snapshot recovery complete for BTC,ETH")

    assert recovery is not None
    assert recovery.kind == "SNAPSHOT_RECOVERY"
    assert recovery.segments == ("BTC","ETH")
