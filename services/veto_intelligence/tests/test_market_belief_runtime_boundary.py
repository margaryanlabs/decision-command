"""Regression guard: unvalidated mathematical research cannot leak into bot code."""
from __future__ import annotations

import ast
from pathlib import Path

import pytest

MODULES = Path(__file__).resolve().parents[1] / "veto_intelligence"
PRODUCTION_PATHS = (
    "engine.py",
    "main.py",
    "admission.py",
    "allocation_admission.py",
    "execution_engine.py",
    "execution_router.py",
    "autonomy_execution_bridge.py",
    "pretrade_engine.py",
    "bot_autonomy_runner.py",
    "decision_repository.py",
    "regime.py",
    "regime_stability.py",
)
RESEARCH_ONLY = (
    "market_belief",
    "market_belief_graph",
    "market_fracture",
    "evidence_error_correlation",
    "shadow_state_repository",
    "belief_vintage_reader",
    "belief_vintage_publisher",
    "belief_validation",
    "belief_data_contract",
    "belief_capture_journal",
    "belief_readiness_cli",
    "market_cognition",
    "market_state_snapshot",
)


@pytest.mark.parametrize("filename", PRODUCTION_PATHS)
def test_unvalidated_math_not_imported_by_production_path(filename):
    code = (MODULES / filename).read_text(encoding="utf-8")
    tree = ast.parse(code)
    imported = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.update(alias.name.split(".")[-1] for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                imported.add(node.module.split(".")[-1])
            imported.update(alias.name for alias in node.names)
    assert not imported.intersection(RESEARCH_ONLY), (
        filename, sorted(imported.intersection(RESEARCH_ONLY))
    )


def test_research_publisher_is_only_in_dedicated_module():
    # This additional text-level check catches dynamic references to the
    # isolated publisher in hot runtime modules (not merely static imports).
    for name in PRODUCTION_PATHS:
        content = (MODULES / name).read_text(encoding="utf-8")
        assert "BeliefVintagePublisher" not in content, name
        assert "publish_observed_pair" not in content, name
        assert "prepare_atomic_capture" not in content, name
        assert "publish_frozen_atomic_capture" not in content, name
        assert "fetch_atomic_capture_window" not in content, name
