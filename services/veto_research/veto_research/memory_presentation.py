"""Bounded UI projection of an already validated DB-pinned checkpoint.

This is not independent replay of every historic origin or a complete archive.
"""
def project(memory, identity, observed):
    if (memory["current_evidence_id"] != identity or memory["observation_ms"] != observed
            or len(memory["active"]) + len(memory["resolved_now"]) > 25):
        raise ValueError("invalid checkpoint identity or size")
    active = [{k: row[k] for k in ("id","origin_evidence_id","origin_ms","known_at_ms",
        "expires_ms","direction","origin_close","confirmation","invalidation")} for row in memory["active"]]
    resolved = [{k: row[k] for k in ("hypothesis_id","origin_evidence_id","origin_ms","expires_ms",
        "direction","status","evaluation_evidence_id","evaluated_ms","observed_close","return_pct")}
        for row in memory["resolved_now"]]
    return {"version":"memory-checkpoint-view-v1","scope":"CHECKPOINT_ONLY",
            "evidence_id":identity,"observed_ms":observed,
            "previous_evidence_id":memory["previous_memory_evidence_id"],
            "active":sorted(active,key=lambda row:row["origin_ms"],reverse=True),
            "resolved":sorted(resolved,key=lambda row:row["origin_ms"],reverse=True),
            "historical_origins_independently_replayed":False}
