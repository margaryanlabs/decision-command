"""Read-only VETO AI Model Lab: evidence gates for *our* registered challengers.

This is a research governance view, not another inference model, trainer, promotion
mechanism or trading system. It only interprets immutable Genesis job/model/review
records under the caller's existing database row-level security.
"""
from __future__ import annotations

import math
import re
import hashlib
import json
from collections import Counter
from datetime import datetime
from typing import Any, Mapping

VERSION = "veto-ai-model-development-v1"
SHA256 = re.compile(r"^[0-9a-f]{64}$")
SHA1 = re.compile(r"^[0-9a-f]{40}$")
MIN_TRAIN_OBSERVATIONS = 60
MIN_HOLDOUT_OBSERVATIONS = 40
MAX_VISIBLE_MODELS = 30

# Model reviews are governed offline by a separate reviewer and independent
# shadow dataset. A recorded review is NOT production deployment authority.
REVIEW_STATES = {
    "shadow_approved": "INDEPENDENT_SHADOW_REVIEW",
    "research_champion_approved": "RESEARCH_CHAMPION_REVIEW",
    "shadow_rejected": "REJECTED",
    "revoked": "REVOKED",
}


def _dict(value: Any) -> Mapping[str, Any]:
    return value if isinstance(value, dict) else {}


def _number(value: Any, *, minimum: float = 0, maximum: float = math.inf) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    try:
        number = float(value)
    except (ValueError,OverflowError):
        return None
    return number if math.isfinite(number) and minimum <= number <= maximum else None


def _integer(value: Any) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        return None
    return value


def _hash(value: Any, pattern: re.Pattern[str] = SHA256) -> bool:
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def _passport_matches(passport: Mapping[str, Any], candidate_id: Any) -> bool:
    claimed=passport.get("passport_hash")
    if not _hash(claimed) or claimed!=candidate_id:
        return False
    try:
        data=json.dumps({k:v for k,v in passport.items() if k!="passport_hash"},
                        sort_keys=True,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode()
        return hashlib.sha256(data).hexdigest()==claimed
    except (ValueError,TypeError,OverflowError):
        return False


def assess_candidate(row: Mapping[str, Any]) -> dict[str, Any]:
    """Conservatively interpret registered OOS evidence; fail closed on corruption.

    A better Brier score is only descriptive on the original holdout. It does not
    prove alpha, financial superiority, calibrated forecasts or robustness.
    """
    metrics = _dict(row.get("evaluation"))
    passport = _dict(row.get("evidence"))
    summary = _dict(passport.get("summary"))
    scope = _dict(passport.get("scope"))
    n_train = _integer(metrics.get("train_count"))
    n_holdout = _integer(metrics.get("holdout_count"))
    brier = _number(metrics.get("brier"), maximum=1)
    baseline = _number(metrics.get("baseline_brier"), maximum=1)
    train_stop = _integer(metrics.get("train_stop_ms"))
    holdout_start = _integer(metrics.get("holdout_start_ms"))
    holdout_stop = _integer(metrics.get("holdout_stop_ms"))

    problems = []
    identity_ok = (
        _hash(row.get("id")) and _hash(row.get("artifact"))
        and _passport_matches(passport,row.get("id"))
        and passport.get("artifact_hash") == row.get("artifact")
        and _hash(passport.get("source_commit"), SHA1)
        and _hash(passport.get("dataset_id"))
        and passport.get("version") == 1
        and summary.get("model_state") == "CANDIDATE"
        and summary.get("evaluation") == metrics
        and all(isinstance(scope.get(k), str) and scope.get(k) for k in ("venue", "symbol", "market", "interval"))
    )
    if not identity_ok:
        problems.append("PROVENANCE_INCOMPLETE")
    timeline_ok = (
        train_stop is not None and train_stop > 0
        and holdout_start is not None and holdout_stop is not None
        and train_stop < holdout_start < holdout_stop
        and row.get("trained_until_ms") == train_stop
    )
    if not timeline_ok:
        problems.append("POINT_IN_TIME_SPLIT_INVALID")
    if n_train is None or n_holdout is None:
        problems.append("SAMPLE_COUNTS_INVALID")
    elif n_train < MIN_TRAIN_OBSERVATIONS or n_holdout < MIN_HOLDOUT_OBSERVATIONS:
        problems.append("INDEPENDENT_SAMPLE_BELOW_REVIEW_GATE")
    if brier is None or baseline is None:
        problems.append("LOSS_METRICS_INVALID")
    elif brier >= baseline:
        problems.append("NO_OFFLINE_BASELINE_IMPROVEMENT")

    latest_review = row.get("review_state")
    if latest_review is not None and latest_review not in REVIEW_STATES:
        problems.append("REVIEW_STATE_INVALID")
    if latest_review in REVIEW_STATES and not _hash(row.get("review_evidence_hash")):
        problems.append("REVIEW_PROOF_MISSING")

    if latest_review == "revoked":
        status = "REVOKED"
    elif latest_review == "shadow_rejected":
        status = "REJECTED"
    elif problems:
        status = "HOLD"
    elif latest_review == "research_champion_approved":
        status = "RESEARCH_CHAMPION_REVIEWED"
    elif latest_review == "shadow_approved":
        status = "SHADOW_REVIEWED"
    else:
        status = "OFFLINE_CANDIDATE"

    if status == "OFFLINE_CANDIDATE":
        problems.append("INDEPENDENT_SHADOW_REVIEW_REQUIRED")
    if status == "SHADOW_REVIEWED":
        problems.append("RESEARCH_CHAMPION_REVIEW_REQUIRED")
    if status == "RESEARCH_CHAMPION_REVIEWED":
        problems.append("PRODUCTION_ADMISSION_SEPARATE")

    # Never enqueue jobs, alter weights or promote a champion here. This is a
    # deterministic next-evidence suggestion, not an autonomous policy action.
    if status in {"REVOKED", "REJECTED"}:
        next_research_step = "STOP_AND_ARCHIVE"
    elif "PROVENANCE_INCOMPLETE" in problems or "POINT_IN_TIME_SPLIT_INVALID" in problems:
        next_research_step = "QUARANTINE_AND_REVERIFY"
    elif "LOSS_METRICS_INVALID" in problems or "SAMPLE_COUNTS_INVALID" in problems:
        next_research_step = "REPAIR_EVALUATION_EVIDENCE"
    elif "INDEPENDENT_SAMPLE_BELOW_REVIEW_GATE" in problems:
        next_research_step = "COLLECT_FRESH_INDEPENDENT_LABELS"
    elif "NO_OFFLINE_BASELINE_IMPROVEMENT" in problems:
        next_research_step = "REVISE_HYPOTHESIS_ON_NEW_TRAINING_DATA"
    elif status == "OFFLINE_CANDIDATE":
        next_research_step = "REQUEST_INDEPENDENT_SHADOW_REVIEW"
    elif status == "SHADOW_REVIEWED":
        next_research_step = "REQUEST_RESEARCH_CHAMPION_REVIEW"
    elif status == "RESEARCH_CHAMPION_REVIEWED":
        next_research_step = "MONITOR_DRIFT_AND_OUTCOMES"
    else:
        next_research_step = "REVIEW_PROOF_GATE"

    created = row.get("created_at")
    return {
        "next_research_step": next_research_step,
        "automatically_queued": False,
        "candidate_id": row.get("id") if _hash(row.get("id")) else None,
        "status": status,
        "review_state": latest_review,
        "created_at": created.isoformat() if isinstance(created, datetime) else None,
        "scope": {k: scope.get(k) for k in ("venue", "symbol", "market", "interval")},
        "metrics": {
            "train_n": n_train, "holdout_n": n_holdout,
            "brier": brier, "baseline_brier": baseline,
            "holdout_improvement": round(baseline - brier, 10)
                if brier is not None and baseline is not None else None,
            "train_stop_ms": train_stop, "holdout_start_ms": holdout_start,
            "holdout_stop_ms": holdout_stop,
        },
        "evidence": {
            "dataset_hash": passport.get("dataset_id") if _hash(passport.get("dataset_id")) else None,
            "passport_hash": passport.get("passport_hash") if _hash(passport.get("passport_hash")) else None,
            "artifact_hash": row.get("artifact") if _hash(row.get("artifact")) else None,
            "review_hash": row.get("review_evidence_hash") if _hash(row.get("review_evidence_hash")) else None,
            "source_commit": passport.get("source_commit") if _hash(passport.get("source_commit"), SHA1) else None,
        },
        "reason_codes": problems,
        "approved_for_live_trading": False,
        "can_mutate_weights": False,
        "grants_execution_authority": False,
    }


def model_lab_snapshot(conn: Any) -> dict[str, Any]:
    """Query only actor-visible Genesis rows; db.session(actor) sets the RLS scope.

    Never retrieve or return credentials, balances, raw trade orders or mutable
    model parameters. Empty registry is an honest empty result, not a mock.
    """
    rows = conn.execute("""
        select m.id,m.artifact,m.trained_until_ms,m.evaluation,m.created_at,
               j.evidence,review.state as review_state,
               review.evidence_hash as review_evidence_hash
        from genesis.models m
        join genesis.research_jobs j on j.id=m.research_job and j.status='complete'
        left join lateral (
          select r.state,r.evidence_hash
          from genesis.model_reviews r where r.candidate=m.id
          order by r.created_at desc,r.id desc limit 1
        ) review on true
        order by m.created_at desc,m.id desc limit %s
    """, (MAX_VISIBLE_MODELS,)).fetchall()
    models = [assess_candidate(row) for row in rows]
    counts = Counter(item["status"] for item in models)
    return {
        "version": VERSION,
        "scope": "OPERATOR_AUTHENTICATED_GENESIS_RESEARCH_ONLY",
        "status": "NO_REGISTERED_MODELS" if not models else "MODEL_REVIEW_AVAILABLE",
        "candidate_count": len(models),
        "counts": dict(sorted(counts.items())),
        "models": models,
        "coverage": "LATEST_30_OPERATOR_VISIBLE_CANDIDATES",
        "quality_claim": "NOT_ESTABLISHED",
        "limitations": [
            "Passport digest is checked against the registry candidate identity; external artifact bytes and review proof still require independent audit.",
            "An offline holdout is not an independently audited live track record.",
            "An existing shadow review is a research approval, not trading/deployment permission.",
            "No general financial-domain benchmark, multi-asset superiority or automated retraining is demonstrated.",
        ],
        "grants_execution_authority": False,
    }
