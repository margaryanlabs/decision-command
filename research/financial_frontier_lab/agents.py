"""Distinct scientific review roles. AI comments are proposals, never evidence."""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from dataclasses import dataclass

ROLES = {
    "methodologist": "Identify data leakage, invalid baselines and sources of spurious association. State falsifiable objections.",
    "falsifier": "Design one negative-control and one replication experiment intended to disprove this result.",
    "question_discovery": "Identify a novel, testable follow-up question revealed by the result; label novelty unverified.",
}


def review(report: dict) -> dict:
    """Deterministic red team is active even when no LLM key exists."""
    result = report["results"]
    low, high = result["descriptive_block_bootstrap_95pct"]
    return {
        "authority": "RESEARCH_ONLY",
        "experiment_id": report["experiment_id"],
        "methodologist": {
            "objections": [
                "OHLCV and aggregate taker buy volume do not identify L2 depth replenishment.",
                "One venue / symbol cannot establish cross-venue or cross-asset generality.",
                "Prior E1a pilot used 2026-10-10-era data; these results are exploratory, not a fresh confirmatory test.",
                "Repeated hypotheses require false-discovery control; descriptive block bootstrap is insufficient for multiple trials.",
            ],
            "data_lineage_present": bool(report.get("data_sha256") and report.get("data_source")),
            "chronological_holdout_reported": bool(report.get("chronology_ms")),
        },
        "falsifier": {
            "delta_confidence_interval_crosses_zero": low <= 0 <= high,
            "negative_controls": [
                "Shift predictor flow one bar into the future as a leakage-detection POSITIVE control (must not be interpreted as usable feature).",
                "Permute taker-flow features within nonoverlapping calendar blocks; compare real features to null distribution.",
            ],
            "required_replication": [
                "Acquire additional independent dates/assets; preregister test before opening labels.",
                "Sequence-complete historical L2 replay is required to test direct E1 hypothesis.",
            ],
        },
        "question_discovery": {
            "candidate": "Is apparent taker-flow uplift regime-dependent or explained by the volatility/depth feedback cycle?",
            "novelty": "NOT_VERIFIED",
            "state": "PROPOSAL_NOT_REGISTERED_NOT_TESTED",
        },
        "publication_gate": "NOT_APPROVED",
        "deployment_gate": "BLOCKED",
    }


@dataclass(frozen=True)
class OptionalLLM:
    model: str
    max_calls: int = 2
    max_output_tokens: int = 650

    def propose(self, report: dict) -> list[dict]:
        """Manually opted-in HTTPS inference. No automatic execution of model output.

        Credentials read from env only. No market data, user details or secrets included.
        No claims of independent validation from model deliberation.
        """
        key = os.environ.get("OPENROUTER_API_KEY", "")
        if not key:
            raise ValueError("Missing OPENROUTER_API_KEY; AI mode cannot run")
        if not self.model or self.max_calls < 1 or self.max_calls > 2:
            raise ValueError("Invalid model/budget")
        # Only aggregated anonymous research metrics go out. Source URL is omitted.
        input_data = {"hypothesis": report["protocol"]["question"], "results": report["results"], "limitations": report["limitations"]}
        output = []
        for role in list(ROLES)[: self.max_calls]:
            body = {
                "model": self.model,
                "messages": [
                    {"role": "system", "content": "You are a skeptical scientific reviewer. Produce exactly one concise critique. Do not assert novelty, discovery, trading alpha, causality or replication. No code execution. Plain text only. " + ROLES[role]},
                    {"role": "user", "content": json.dumps(input_data, sort_keys=True)},
                ],
                "max_tokens": self.max_output_tokens,
                "temperature": 0.1,
            }
            request = urllib.request.Request(
                "https://openrouter.ai/api/v1/chat/completions",
                data=json.dumps(body).encode(),
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(request, timeout=35) as response:
                    raw = json.loads(response.read(65_536))
                answer = str(raw["choices"][0]["message"]["content"])
                output.append({"role": role, "type": "UNVERIFIED_AI_CRITIQUE", "model": self.model, "text": answer[:5000]})
            except (urllib.error.URLError, ValueError, KeyError, IndexError) as exc:
                output.append({"role": role, "type": "AI_CRITIQUE_FAILED", "error_class": type(exc).__name__})
                break
        return output
