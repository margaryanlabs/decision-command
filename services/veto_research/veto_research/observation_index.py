"""Bind an immutable prior receipt to the authoritative completed DB index."""


def verify_index(row,brief,artifact_id,available_ms):
    if row is None:
        return
    evidence=brief["evidence"]
    if (row["artifact_id"]!=artifact_id or row["evidence_id"]!=evidence["id"]
        or row["raw_sha256"]!=evidence["raw_sha256"] or row["observed_ms"]!=evidence["observation_time_ms"]
        or type(available_ms) is not int or row["available_ms"]!=available_ms
        or evidence["ingestion_time_ms"]>available_ms):
        raise ValueError("prior observation index mismatch")
