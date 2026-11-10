"""VETO Intelligence / offline forward trial protocol v1.

A deterministic protocol-and-evidence reviewer, deliberately disconnected from
DB writes, execution engines, strategy promotion and customer capital.
A local SHA256 digest is NOT an independent timestamp, public registration,
or proof that data was committed before the market outcome was known.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from math import isfinite
from statistics import mean

PROTOCOL_VERSION = "veto-trial-protocol/1.0"


@dataclass(frozen=True, slots=True)
class PreparedTrial:
    trial_id: str
    strategy_version: str
    benchmark_version: str
    venue: str
    instrument: str
    prepared_at: datetime
    starts_at: datetime
    ends_at: datetime
    observation_interval_seconds: int
    fee_assumption_bps: float
    slippage_assumption_bps: float
    minimum_samples: int


@dataclass(frozen=True, slots=True)
class ForwardPair:
    observed_at: datetime
    strategy_net_bps: float
    benchmark_net_bps: float
    source_fingerprint: str


def _utc(value: datetime) -> datetime:
    if not isinstance(value, datetime) or value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("UTC-aware timestamps are required")
    return value.astimezone(timezone.utc)


def _validate(trial: PreparedTrial) -> tuple[datetime, datetime, datetime, int]:
    if any(not isinstance(x, str) or not x.strip() or len(x) > 128
           for x in (trial.trial_id, trial.strategy_version, trial.benchmark_version,
                     trial.venue, trial.instrument)):
        raise ValueError("Complete bounded trial identity is required")
    prepared, start, end = map(_utc, (trial.prepared_at, trial.starts_at, trial.ends_at))
    seconds = trial.observation_interval_seconds
    if not isinstance(seconds, int) or isinstance(seconds, bool) or seconds < 60 or seconds > 86400:
        raise ValueError("Unsupported fixed observation interval")
    if prepared >= start or start >= end:
        raise ValueError("Trial must be prepared BEFORE forward evidence window")
    span = (end-start).total_seconds()
    if span % seconds != 0 or span / seconds > 10000:
        raise ValueError("Trial horizon must contain bounded exact observation slots")
    count = int(span // seconds)
    if (not isinstance(trial.minimum_samples, int) or isinstance(trial.minimum_samples, bool)
            or trial.minimum_samples < 30 or trial.minimum_samples > count):
        raise ValueError("Minimum must fit the actual forward window")
    if (any(not isinstance(x, (int,float)) or isinstance(x,bool) or not isfinite(x)
            or x < 0 or x > 100
            for x in (trial.fee_assumption_bps,trial.slippage_assumption_bps))):
        raise ValueError("Finite, nonnegative bounded cost assumptions required")
    return prepared,start,end,count


def prepare_trial_manifest(trial: PreparedTrial) -> dict:
    """Create an inspectable immutable payload, NOT a publicly attested trial."""
    prepared,start,end,count = _validate(trial)
    payload = asdict(trial)
    for key, timestamp in (("prepared_at",prepared),("starts_at",start),("ends_at",end)):
        payload[key] = timestamp.isoformat()
    payload["protocol_version"] = PROTOCOL_VERSION
    digest=sha256(json.dumps(payload,sort_keys=True,separators=(",",":"),
                             allow_nan=False).encode("utf-8")).hexdigest()
    return {"protocol":payload,"local_digest":digest,"planned_observation_slots":count,
            "status":"PREPARED_NOT_EXTERNALLY_ATTESTED",
            "real_execution_enabled":False,"strategy_promotion_authorized":False}


def review_forward_trial(trial: PreparedTrial, pairs: list[ForwardPair],
                         *, now: datetime, expected_digest: str) -> dict:
    """Fail closed on missing, altered, nonchronological or pre-window evidence.

    All slots must be present. The values are already *net* bps from a distinct
    accounting source, not recomputed from fictional fills here. A complete
    descriptive window still cannot certify alpha or grant execution permission.
    """
    manifest=prepare_trial_manifest(trial)
    result={"version":PROTOCOL_VERSION,"trial_id":trial.trial_id,
            "local_digest":manifest["local_digest"],
            "state":"WITHHELD","reason":"UNVERIFIED",
            "observations":0,"mean_relative_net_bps":None,
            "positive_pair_fraction":None,"independent_proof":False,
            "eligible_for_live":False,"promotion_authorized":False,
            "persistence_verified":False}
    if not isinstance(expected_digest,str) or expected_digest!=manifest["local_digest"]:
        return {**result,"reason":"PROTOCOL_DIGEST_MISMATCH"}
    _,start,end,count=_validate(trial)
    if _utc(now) < end:
        return {**result,"state":"PENDING","reason":"FORWARD_WINDOW_NOT_CLOSED"}
    if not isinstance(pairs,list) or len(pairs)!=count:
        return {**result,"reason":"MISSING_OR_EXCESS_OBSERVATIONS"}
    differences=[]
    for idx,record in enumerate(pairs):
        expected=start+timedelta(seconds=(idx+1)*trial.observation_interval_seconds)
        if not isinstance(record,ForwardPair) or _utc(record.observed_at)!=expected:
            return {**result,"reason":"TIME_GAP_DUPLICATE_OR_REORDER"}
        if not isinstance(record.source_fingerprint,str) or len(record.source_fingerprint)<8:
            return {**result,"reason":"SOURCE_FINGERPRINT_MISSING"}
        values=(record.strategy_net_bps,record.benchmark_net_bps)
        if any(not isinstance(x,(int,float)) or isinstance(x,bool) or not isfinite(x) for x in values):
            return {**result,"reason":"NONFINITE_NET_RESULT"}
        differences.append(record.strategy_net_bps-record.benchmark_net_bps)
    return {**result,"state":"DESCRIPTIVE_FORWARD_ONLY","reason":"COMPLETE_UNATTESTED_PAIR_WINDOW",
            "observations":count,"mean_relative_net_bps":mean(differences),
            "positive_pair_fraction":sum(x>0 for x in differences)/count}
