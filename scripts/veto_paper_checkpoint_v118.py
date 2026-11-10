#!/usr/bin/env python3
"""V118 public Paper hash checkpoint archiver for GitHub Actions.

Only public-run hashes (never credentials, orders or customer data).
The previous checkpoint anchor MUST still exist in Supabase at the
same sequence and hash before a new snapshot may be committed.
GitHub Git objects provide a second failure domain, NOT WORM immutability.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

SOURCE = (
    "https://zomtqhwbkzvgbaxfzxvs.supabase.co/functions/v1/"
    "veto-chart-paper-checkpoint"
)
ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "docs/charts-release/v118-checkpoints"
SHA256 = re.compile(r"^[0-9a-f]{64}$")
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
EVALUATOR = re.compile(r"^[0-9a-f]{12}$")
TYPES = {"MOMENTUM", "BASELINE_DCA", "VETO_GUARDED", "MEAN_REVERSION", "BREAKOUT"}
UTC = dt.timezone.utc


class CheckpointError(RuntimeError):
    pass


def utc_time(value: str) -> dt.datetime:
    if not isinstance(value, str):
        raise CheckpointError("INVALID_CAPTURE_TIME")
    try:
        parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise CheckpointError("INVALID_CAPTURE_TIME") from exc
    if parsed.tzinfo is None:
        raise CheckpointError("MISSING_TIMEZONE")
    return parsed.astimezone(UTC)


def fetch_json(url: str) -> dict:
    if not url.startswith(SOURCE):
        raise CheckpointError("UNTRUSTED_CHECKPOINT_HOST")
    request = urllib.request.Request(
        url, headers={"Accept": "application/json", "User-Agent": "VETO-V118-Archive/1"}
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            if response.status != 200:
                raise CheckpointError("CHECKPOINT_HTTP_FAILURE")
            raw = response.read(100_001)
            if len(raw) > 100_000:
                raise CheckpointError("CHECKPOINT_TOO_LARGE")
    except (OSError, TimeoutError) as exc:
        raise CheckpointError("CHECKPOINT_SOURCE_UNREACHABLE") from exc
    try:
        value = json.loads(raw)
    except (ValueError, UnicodeError) as exc:
        raise CheckpointError("BAD_CHECKPOINT_JSON") from exc
    if not isinstance(value, dict):
        raise CheckpointError("BAD_CHECKPOINT_OBJECT")
    return value


def validate_snapshot(value: dict, now: dt.datetime | None = None) -> dict:
    if (
        value.get("schema_version") != 1
        or value.get("type") != "VETO_PUBLIC_PAPER_HEADS_V118"
        or value.get("scope") != "PUBLIC_OBSERVERS_ONLY"
        or value.get("independent_immutable_archive") is not False
        or value.get("current_head_only") is not True
    ):
        raise CheckpointError("INVALID_PUBLIC_CHECKPOINT_SCOPE")
    runs = value.get("runs")
    if not isinstance(runs, list) or not 1 <= len(runs) <= 20 or value.get("run_count") != len(runs):
        raise CheckpointError("INCOMPLETE_PUBLIC_RUNS")
    identities = []
    for r in runs:
        if not isinstance(r, dict):
            raise CheckpointError("INVALID_RUN_OBJECT")
        if (
            not isinstance(r.get("run_id"), str)
            or not UUID.fullmatch(r["run_id"])
            or r.get("symbol") not in ("BTC", "ETH", "SOL")
            or r.get("strategy") not in TYPES
            or type(r.get("head_sequence")) is not int
            or r["head_sequence"] < 1
            or r["head_sequence"] > 1_000_000_000_000
            or not isinstance(r.get("head_sha256"), str)
            or not SHA256.fullmatch(r["head_sha256"])
            or not isinstance(r.get("execution_policy_sha256"), str)
            or not SHA256.fullmatch(r["execution_policy_sha256"])
            or (r.get("evaluator_source_tag") is not None and
                (not isinstance(r["evaluator_source_tag"], str)
                 or not EVALUATOR.fullmatch(r["evaluator_source_tag"])))
        ):
            raise CheckpointError("INVALID_PUBLIC_RUN_HEAD")
        identities.append(r["run_id"])
    if len(set(identities)) != len(identities):
        raise CheckpointError("DUPLICATE_RUN_ID")
    captured = utc_time(value.get("captured_at_utc"))
    if now:
        age = (now.astimezone(UTC) - captured).total_seconds()
        if age < -120 or age > 600:
            raise CheckpointError("STALE_OR_FUTURE_CHECKPOINT")
    return value


def last_checkpoint(directory: Path) -> dict | None:
    files = sorted(directory.glob("*.json")) if directory.is_dir() else []
    if not files:
        return None
    try:
        obj = json.loads(files[-1].read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise CheckpointError("PREVIOUS_CHECKPOINT_CORRUPT") from exc
    return validate_snapshot(obj)


def verify_prior_anchors(previous: dict, current: dict) -> None:
    old_runs = {r["run_id"]: r for r in previous["runs"]}
    now_runs = {r["run_id"]: r for r in current["runs"]}
    if utc_time(current["captured_at_utc"]) <= utc_time(previous["captured_at_utc"]):
        raise CheckpointError("CHECKPOINT_CLOCK_REGRESSION")
    for run_id, past in old_runs.items():
        latest = now_runs.get(run_id)
        if latest is None:
            raise CheckpointError(f"PUBLIC_RUN_REMOVED:{run_id}")
        old_seq = past["head_sequence"]
        new_seq = latest["head_sequence"]
        if new_seq < old_seq:
            raise CheckpointError(f"CHAIN_ROLLBACK:{run_id}")
        if new_seq == old_seq:
            if latest["head_sha256"] != past["head_sha256"]:
                raise CheckpointError(f"CHAIN_HEAD_REWRITTEN:{run_id}")
            continue
        params = urllib.parse.urlencode({"run_id": run_id, "seq": str(old_seq)})
        proof = fetch_json(SOURCE + "?" + params)
        if (
            proof.get("schema_version") != 1
            or proof.get("type") != "VETO_PUBLIC_PAPER_ANCHOR_V118"
            or proof.get("run_id") != run_id
            or proof.get("seq") != old_seq
            or proof.get("found") is not True
            or proof.get("event_hash") != past["head_sha256"]
        ):
            raise CheckpointError(f"PREVIOUS_ANCHOR_CHANGED:{run_id}")


def archive_snapshot(directory: Path = ARCHIVE, dry_run: bool = False) -> Path:
    current = validate_snapshot(fetch_json(SOURCE), dt.datetime.now(UTC))
    previous = last_checkpoint(directory)
    if previous:
        verify_prior_anchors(previous, current)
    stamp = utc_time(current["captured_at_utc"]).strftime("%Y%m%dT%H%M%SZ")
    output = directory / (stamp + ".json")
    if output.exists():
        raise CheckpointError("CHECKPOINT_ALREADY_EXISTS")
    if not dry_run:
        directory.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(current, ensure_ascii=False, indent=2, sort_keys=True)
                          + "\n", encoding="utf-8")
    print(
        f"V118 {'DRY_RUN' if dry_run else 'CHECKPOINT_OK'} "
        f"public_runs={len(current['runs'])} "
        f"prior_verified={bool(previous)} path={output.as_posix()}"
    )
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    try:
        archive_snapshot(dry_run=args.dry_run)
    except CheckpointError as error:
        print(f"V118_CHECKPOINT_FAILED: {error}", file=sys.stderr)
        sys.exit(1)
