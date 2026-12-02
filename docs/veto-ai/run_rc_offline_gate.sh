#!/usr/bin/env bash
# Local/QA runner only. Dependencies must already be installed in an isolated checkout.
set -euo pipefail
if [[ $# != 2 || ! "$1" =~ ^[0-9a-f]{40}$ || ! "$2" =~ ^(node|python)$ ]]; then
  echo 'Usage: run_rc_offline_gate.sh <expected-40-char-commit> <node|python>' >&2
  exit 2
fi
expected=$1
mode=$2
cd "$(git rev-parse --show-toplevel)"
actual=$(git rev-parse HEAD)
if [[ "$actual" != "$expected" ]]; then
  echo 'HOLD: checkout revision mismatch' >&2
  exit 3
fi
# Use a temporary home and an explicit environment allowlist for the tests/build.
# This does not replace infrastructure-level network and credential isolation.
qa_home=$(mktemp -d)
trap 'rm -rf "$qa_home"' EXIT
run() { env -i PATH="$PATH" HOME="$qa_home" CI=true PYTHONPATH=services/veto_research "$@"; }
printf 'VETO_AI_RC_GATE_START sha=%s mode=%s\n' "$actual" "$mode"
if [[ "$mode" == node ]]; then
  run node --version
  run node scripts/generate-route-tree.mjs
  run npm run typecheck
  run npm run typecheck:charts
  run npm run test:synapse-gateway
  # The wire fixture invokes Python; run it in the Python gate below.
  run node --experimental-strip-types --test tests/veto-ai-rc-gateway.integration.mjs tests/veto-mobile-preview-origin.test.mjs tests/veto-ai-dialogue.test.mjs tests/veto-ai-dialogue-history.test.mjs tests/veto-ai-verified-candles.test.mjs tests/veto-ai-research-visuals.test.mjs tests/veto-ai-memory-checkpoint.test.mjs tests/veto-financial-context.test.mjs tests/veto-financial-router.test.mjs tests/veto-equity-research.test.mjs tests/veto-valuation-research.test.mjs tests/veto-earnings-research.test.mjs tests/veto-fund-research.test.mjs tests/veto-commodity-research.test.mjs tests/veto-fx-rates-research.test.mjs tests/veto-crypto-research.test.mjs tests/veto-portfolio-research.test.mjs tests/veto-financial-world.test.mjs tests/veto-cross-market-research.test.mjs tests/veto-reasoning-research.test.mjs tests/veto-claim-verification.test.mjs tests/veto-financial-knowledge.test.mjs tests/veto-knowledge-memory.test.mjs tests/veto-belief-revision.test.mjs tests/veto-uncertainty-research.test.mjs tests/veto-eye-world-context.test.mjs tests/veto-portfolio-local-intelligence.test.mjs tests/veto-chart-financial-reference.test.mjs tests/veto-ai-labs-handoff.test.mjs tests/veto-ai-v3-data-rights.test.mjs tests/veto-ai-public-admission.test.mjs tests/veto-charts-auth-boundary.test.mjs
  # Collect isolated compiler evidence before monorepo prebuild. This is NOT
  # full release approval: all original lifecycle checks still run below.
  run npm --ignore-scripts run build
  # Isolated browser harness serves actual V2 components with synthetic receipts.
  # Download the existing Playwright version's browser; no real account or API access.
  run npx playwright install chromium --only-shell
  run node tests/veto-ai-v2-browser-qa.mjs
  printf 'VETO_AI_SYNTHETIC_BROWSER_GATE_PASS sha=%s\n' "$actual"
  printf 'VETO_AI_SCOPED_COMPILE_PASS sha=%s full_release_gate=PENDING\n' "$actual"
  # Preserve the original complete npm lifecycle, including prebuild tests.
  # No full PASS or published QA status page if any shared gate fails.
  run npm run build
else
  run python --version
  run python -m unittest discover -s docs/veto-ai -p "test_runtime_gate.py" -v
  run python -m unittest discover -s docs/veto-ai -p "test_sequence_gate.py" -v
  run python -m compileall -q services/veto_research/veto_research
  for suite in test_rc_api_handlers test_council_memory test_sentinel_publication_boundary test_memory_checkpoint_boundary test_agent_evidence_boundary test_memory_agent_lifecycle test_planner_boundary test_financial_memory test_contextual_agent test_scenario_sentinel test_live_sequence_acceptance test_current_capture_integrity test_worker_capture_boundary test_continuous_market test_model_lab_api test_official_macro_evidence test_sec_pit_benchmark test_finance_benchmark test_native_holdout test_finance_paired_comparison test_model_development test_challenger_diagnostics test_model_gateway test_native_dev_benchmark test_dialogue test_candle_projection test_memory_presentation test_core03_explanations test_hypothesis_archive test_hypothesis_cohort test_hypothesis_book test_reasoning_context; do
    # unittest discovery can exit 0 after discovering no tests; reject a missing suite file.
    [[ -f "services/veto_research/tests/$suite.py" ]] || { echo "HOLD: missing suite $suite" >&2; exit 4; }
    run python -m unittest discover -s services/veto_research/tests -p "$suite.py" -v
  done
  run node --experimental-strip-types --test tests/veto-ai-wire-contract.integration.mjs
fi
printf 'VETO_AI_RC_GATE_PASS sha=%s mode=%s\n' "$actual" "$mode"
