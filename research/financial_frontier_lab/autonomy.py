"""Bounded, deterministic, research-only autonomous scientific cycle.

This is an orchestrator, not an autonomous scientific authority or trading bot.
No network use, background scheduler, self-modifying code, or arbitrary model code execution.
"""
from __future__ import annotations

import json
import os
import sqlite3
from dataclasses import asdict, dataclass
from pathlib import Path
from statistics import mean

from .agents import review
from .engine import (
    HYPOTHESIS_ID, PROTOCOL, VERSION, Registry, _dataset, _predict, canonical,
    digest, read_bars, run_e1a, utc_now,
)

CYCLE_VERSION = "financial-frontier-bounded-discovery-v0.2"


@dataclass(frozen=True, slots=True)
class CycleBudget:
    """Enforced maximum work per explicit invocation; zero external/model/trading calls."""

    max_experiments: int = 1
    max_external_requests: int = 0
    max_llm_calls: int = 0
    max_trade_actions: int = 0
    max_negative_controls: int = 4

    def validate(self) -> None:
        if self.max_experiments != 1:
            raise ValueError("v0.2 has exactly one allowlisted research protocol per cycle")
        if self.max_external_requests or self.max_llm_calls or self.max_trade_actions:
            raise ValueError("Scientific cycles are offline only; network, LLM and trading actions forbidden")
        if not isinstance(self.max_negative_controls, int) or isinstance(self.max_negative_controls, bool):
            raise ValueError("Invalid negative-control budget")
        if not 1 <= self.max_negative_controls <= 6:
            raise ValueError("Negative controls budget must be 1..6")


def _controls(bars: list, repetitions: int) -> dict:
    """Deliberately misalign FLOW while retaining all other point-in-time features.

    It is a negative control, not a discovery test. Each chronological partition
    is independently cyclically shifted; no row crosses train/test boundaries.
    Do not use the control to tune or select a production model.
    """
    rows = _dataset(bars)
    total = len(rows)
    start = int(total * PROTOCOL["training_fraction"])
    stop = int(total * (PROTOCOL["training_fraction"] + PROTOCOL["buffer_fraction"]))
    base_train = rows[:start]
    base_test = rows[stop + PROTOCOL["purge_rows"]:]
    if len(base_train) < 100 or len(base_test) < 30:
        raise ValueError("Not enough rows for negative controls")
    original = _predict(base_train, base_test, feature_key="x_extended")
    y = [row["y"] for row in base_test]
    original_brier = mean((p - yy) ** 2 for p, yy in zip(original, y))

    def shift(segment: list[dict], offset: int) -> list[dict]:
        n = len(segment)
        k = offset % n
        if k == 0:
            raise ValueError("Negative-control shift cannot be zero")
        output = []
        for i, row in enumerate(segment):
            # The BASELINE is unchanged. Shift only FLOW proxy fields together.
            flow = segment[(i - k) % n]["x_extended"][2:]
            output.append({**row, "x_extended": row["x_base"] + flow})
        return output

    shuffled = []
    for iteration in range(repetitions):
        # Fixed preregistered offsets well beyond the 1-bar label horizon.
        offset = 11 + 13 * iteration
        synthetic_train = shift(base_train, offset)
        synthetic_test = shift(base_test, offset)
        prediction = _predict(synthetic_train, synthetic_test, feature_key="x_extended")
        shuffled.append({
            "shift_bars": offset,
            "brier": mean((p - yy) ** 2 for p, yy in zip(prediction, y)),
        })
    return {
        "type": "TEMPORALLY_MISALIGNED_TAKER_FLOW_NEGATIVE_CONTROLS",
        "role": "DIAGNOSTIC_NOT_CONFIRMATORY",
        "original_extended_brier": original_brier,
        "misaligned_variants": shuffled,
        "interpretation": "Compare descriptive performance only; cyclic shifts are not exchangeable randomizations and do not supply a p-value.",
    }


def _next_question(report: dict, critic: dict, control: dict, cycle_id: str) -> dict:
    ci = report["results"]["descriptive_block_bootstrap_95pct"]
    if ci[0] <= 0 <= ci[1]:
        question = "Does taker-flow contain incremental forecast information conditional on an ex-ante volatility regime in independent future periods?"
        requirement = "Acquire prospective post-2026-10-10 observations and freeze regime thresholds before reading labels."
    else:
        question = "Can the observed taker-flow proxy effect survive preregistered multi-asset and cross-venue replication beyond the original period?"
        requirement = "Acquire independent venue/date observations and test untouched pre-registered labels."
    return {
        "candidate_id": digest({"parent": report["experiment_id"], "cycle": cycle_id, "question": question, "cycle_version": CYCLE_VERSION}),
        "parent_hypothesis_id": HYPOTHESIS_ID,
        "question": question,
        "null_hypothesis": "No incremental, stable out-of-sample information beyond proper baselines.",
        "required_next_evidence": requirement,
        "falsification": "Reject or downgrade if OOS uplift vanishes after controls, or depends on sampling/repeated testing.",
        "novelty": "NOT_VERIFIED",
        "status": "PROPOSED_UNVERIFIED_NOT_EXECUTABLE",
        "approval_required": True,
        "no_trade_authority": True,
        "informed_by": ["E1a_BRIER_BOOTSTRAP", control["type"], "ADVERSARIAL_REVIEW"],
    }


class CycleLedger:
    def __init__(self, connection: sqlite3.Connection):
        self.con = connection
        self.con.execute("CREATE TABLE IF NOT EXISTS scientific_cycles (id TEXT PRIMARY KEY, payload TEXT NOT NULL, payload_sha256 TEXT NOT NULL, recorded_at TEXT NOT NULL)")
        self.con.execute("CREATE TABLE IF NOT EXISTS proposed_questions (id TEXT PRIMARY KEY, parent_cycle TEXT NOT NULL REFERENCES scientific_cycles(id), payload TEXT NOT NULL, status TEXT NOT NULL CHECK(status='PROPOSED_UNVERIFIED_NOT_EXECUTABLE'))")
        self.con.commit()

    def load(self, cycle_id: str) -> dict | None:
        row = self.con.execute("SELECT payload, payload_sha256 FROM scientific_cycles WHERE id=?", (cycle_id,)).fetchone()
        if row is None:
            return None
        if digest(json.loads(row[0])) != row[1]:
            raise ValueError("Cycle ledger integrity failure")
        return json.loads(row[0])

    def save(self, cycle: dict) -> bool:
        cycle_id = cycle["cycle_id"]
        existing = self.load(cycle_id)
        if existing is not None:
            if existing != cycle:
                raise ValueError("Attempt to mutate a completed scientific cycle")
            return False
        question = cycle["proposed_next_question"]
        with self.con:
            self.con.execute("INSERT INTO scientific_cycles VALUES (?, ?, ?, ?)", (
                cycle_id, canonical(cycle).decode(), digest(cycle), utc_now()))
            self.con.execute("INSERT INTO proposed_questions VALUES (?, ?, ?, ?)", (
                question["candidate_id"], cycle_id, canonical(question).decode(),
                "PROPOSED_UNVERIFIED_NOT_EXECUTABLE"))
        return True

    def status(self) -> dict:
        cycles = self.con.execute("SELECT id, recorded_at FROM scientific_cycles ORDER BY recorded_at").fetchall()
        queued = self.con.execute("SELECT id, parent_cycle, status FROM proposed_questions ORDER BY id").fetchall()
        return {
            "completed_cycles": [{"id": r[0], "recorded_at": r[1]} for r in cycles],
            "proposed_questions": [{"id": r[0], "parent_cycle": r[1], "status": r[2]} for r in queued],
            "promotion_authority": "NONE",
        }


def run_cycle(csv_path: Path, *, source: str, home: Path,
              budget: CycleBudget = CycleBudget()) -> dict:
    """Run ONE auditable, idempotent offline research cycle from already-acquired data.

    No automatic science claims, automatic promotion, credentials or network calls.
    Only approved protocol E1a is executable. Any new questions enter queue only.
    """
    budget.validate()
    if not source or not source.strip():
        raise ValueError("Named market-data provenance is required")
    bars, data_sha = read_bars(csv_path)
    identity = {
        "orchestrator": CYCLE_VERSION,
        "research_protocol": VERSION,
        "protocol_sha256": digest(PROTOCOL),
        "dataset_sha256": data_sha,
        "source": source,
        "budget": asdict(budget),
    }
    cycle_id = digest(identity)
    registry = Registry(home / "registry.sqlite3")
    try:
        registry.seed()
        ledger = CycleLedger(registry.con)
        existing = ledger.load(cycle_id)
        if existing is not None:
            # Fail closed if a duplicate cycle's experimental evidence went missing.
            e_id = existing["experiment_id"]
            row = registry.con.execute("SELECT id FROM experiments WHERE id=?", (e_id,)).fetchone()
            if not row:
                raise ValueError("Completed cycle without experiment ledger entry")
            return {**existing, "idempotent_replay": True}

        # Explicitly allowlisted protocol. No dynamic code or researcher-generated task execution.
        report = run_e1a(bars, data_sha256=data_sha, source=source)
        critic = review(report)
        controls = _controls(bars, budget.max_negative_controls)
        candidate = _next_question(report, critic, controls, cycle_id)
        result = {
            "cycle_id": cycle_id,
            "identity": identity,
            "experiment_id": report["experiment_id"],
            "scientific_authority": "RESEARCH_ONLY",
            "science_state": report["status"],
            "steps_executed": ["DATA_VALIDATION", "PREREGISTERED_E1A", "RED_TEAM", "NEGATIVE_CONTROLS", "QUESTION_PROPOSAL"],
            "evidence": {
                "experiment_report_sha256": report["result_sha256"],
                "actual_results": report["results"],
                "negative_controls": controls,
                "scientific_review": critic,
            },
            "proposed_next_question": candidate,
            "discoveries": [],
            "production_decision": "BLOCKED",
            "limitations": [
                "Direct L2 E1 remains untested: OHLCV/taker volume cannot reconstruct L2 replenishment.",
                "Data already examined historically; no independent confirmatory holdout or multiple-testing adjustment.",
                "Different scientific roles here are functions, not independently executing or observing scientific agents.",
                "Scientific question proposal is not a validated discovery and requires human protocol approval.",
            ],
        }
        # Persist experiment first, followed by atomic cycle + question ledger entries.
        registry.record(report)
        ledger.save(result)
        folder = home / "cycles"
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / (cycle_id + ".json")
        if target.exists():
            if json.loads(target.read_text(encoding="utf-8")) != result:
                raise ValueError("Existing cycle artifact differs from immutable ledger")
        else:
            tmp = folder / (cycle_id + ".tmp")
            tmp.write_text(json.dumps(result, indent=2, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
            os.replace(tmp, target)
        return {**result, "idempotent_replay": False}
    finally:
        registry.con.close()
