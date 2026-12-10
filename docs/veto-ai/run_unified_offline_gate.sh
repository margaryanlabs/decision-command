#!/usr/bin/env bash
# Existing QA only. No deployment, feature flags, production credentials or approval.
set -euo pipefail
[[ $# == 2 && "$1" =~ ^[0-9a-f]{40}$ && "$2" =~ ^(node|python)$ ]] || exit 2
source_root=$(git rev-parse --show-toplevel)
cd "$source_root"
actual=$(git rev-parse HEAD)
[[ "$actual" == "$1" ]] || { echo 'HOLD: checkout revision mismatch' >&2; exit 3; }
# Never execute the gate against modified tracked sources. Render can prepare
# dependencies before invoking this script; recover by checking out the exact
# approved revision separately, not by resetting the existing worktree.
tracked_changes=$(git status --porcelain --untracked-files=no)
if [[ -n "$tracked_changes" ]]; then
  printf 'UNIFIED_GATE_DIRTY_CHECKOUT sha=%s\n%s\n' "$actual" "$tracked_changes" >&2
  [[ "${VETO_QA_CLEAN_CHECKOUT:-0}" != 1 ]] || { echo 'HOLD: isolated checkout is dirty' >&2; exit 3; }
  isolated_home=$(mktemp -d)
  isolated_checkout="$isolated_home/checkout"
  cleanup_isolated(){
    if [[ -f "$isolated_checkout/.git" ]]; then
      git -C "$source_root" worktree remove --force "$isolated_checkout" || true
    fi
    rm -rf -- "$isolated_home"
  }
  trap cleanup_isolated EXIT
  rm -rf -- "$source_root/.veto-ai-qa-public"
  git worktree add --detach --quiet "$isolated_checkout" "$actual"
  [[ "$(git -C "$isolated_checkout" rev-parse HEAD)" == "$actual" ]] || exit 3
  [[ -z "$(git -C "$isolated_checkout" status --porcelain --untracked-files=no)" ]] || { echo 'HOLD: isolated checkout is dirty' >&2; exit 3; }
  (
    cd "$isolated_checkout"
    VETO_QA_CLEAN_CHECKOUT=1 bash docs/veto-ai/run_unified_offline_gate.sh "$actual" "$2"
  )
  # Only publish the child gate's allowlisted receipts after successful completion.
  [[ -f "$isolated_checkout/.veto-ai-qa-public/index.html" ]] || exit 3
  cp -R -- "$isolated_checkout/.veto-ai-qa-public" "$source_root/.veto-ai-qa-public"
  exit 0
fi
mode=$2
qa_home=$(mktemp -d)
copilot_checkout="$qa_home/copilot"
cleanup(){
  if [[ -f "$copilot_checkout/.git" ]]; then
    git -C "$source_root" worktree remove --force "$copilot_checkout"
  fi
  for checkout in "$qa_home/native-node" "$qa_home/native-python"; do
    if [[ -f "$checkout/.git" ]]; then git -C "$source_root" worktree remove --force "$checkout" || true; fi
  done
  rm -rf "$qa_home"
}
trap cleanup EXIT
run(){ env -i PATH="$PATH" HOME="$qa_home" CI=true RENDER_GIT_COMMIT="$actual" PYTHONPATH=services/veto_research "$@"; }
step(){
  local name="$1" status
  shift
  printf 'UNIFIED_GATE_START sha=%s stage=%s\n' "$actual" "$name"
  if run "$@"; then
    printf 'UNIFIED_GATE_PASS sha=%s stage=%s\n' "$actual" "$name"
  else
    status=$?
    printf 'UNIFIED_GATE_FAIL sha=%s stage=%s exit=%s\n' "$actual" "$name" "$status" >&2
    return "$status"
  fi
}
run_copilot(){
  git worktree add --detach --quiet "$copilot_checkout" "$actual" || return "$?"
  (
    cd "$copilot_checkout" || exit "$?"
    ln -s "$source_root/node_modules" node_modules || exit "$?"
    local tracked_changes
    tracked_changes=$(git status --porcelain --untracked-files=no) || exit "$?"
    if [[ -n "$tracked_changes" ]]; then
      printf 'CoPilot checkout has tracked changes:\n%s\n' "$tracked_changes" >&2
      exit 1
    fi
    step copilot_full_browser node scripts/veto-copilot-qa.mjs --browser || exit "$?"
    # Reuse exact review bundle and installed Chromium. Only synthetic fixture receipts/captures.
    step qre_chart_browser node scripts/veto-qre-chart-fixture-qa.mjs "$qa_home/qre-chart-evidence"
  )
}
# Receipt-only publication (including allowlisted synthetic chart screenshots); never publish application bundles or private research artifacts.
rm -rf .veto-ai-qa-public
printf 'UNIFIED_GATE_START sha=%s mode=%s\n' "$actual" "$mode"
if [[ "$mode" == node ]]; then
  # Credential-free hosted diagnostic, separate from offline acceptance.
  # Only fixed public endpoints, GET/OPTIONS; failures never approve a release.
  live_status=0
  run node mobile/scripts/api-preflight.mjs --strict --compare-render || live_status=$?
  printf 'UNIFIED_LIVE_DIAGNOSTIC sha=%s exit=%s commercial_release=HOLD\n' "$actual" "$live_status"
  step npm_ci npm ci --no-audit --no-fund
  # Explicit integrated regression suite for all QRE candidate changes.
  # Never treat targeted source checks as a full Node acceptance result.
  step qre_integrated_regressions node --experimental-strip-types --test \
    tests/auto-chart-analysis.test.mjs \
    tests/veto-ai-workspace.test.mjs \
    tests/veto-synapse-gateway.test.mjs \
    tests/veto-server-context-review.test.mjs \
    tests/veto-appearance.test.mjs \
    tests/veto-chart-comparison-polish.test.mjs \
    tests/veto-chart-decision-cockpit.test.mjs \
    tests/veto-chart-engine-comparison.test.mjs \
    tests/veto-chart-price-gesture.test.mjs \
    tests/veto-charts-structure.test.mjs \
    tests/veto-charts-v81-renderer-comparison.test.mjs \
    tests/veto-charts-v83-manual-drawing-touch.test.mjs \
    tests/veto-charts-v84-precision-gestures.test.mjs \
    tests/veto-qre-layout-frames.test.mjs \
    tests/veto-qre-market-stream-pool.test.mjs \
    tests/veto-qre-intelligence-signature.test.mjs \
    tests/veto-qre-evidence-reveal.test.mjs \
    tests/veto-qre-cross-product-design.test.mjs \
    tests/veto-qre-archive-request-scope.test.mjs \
    tests/veto-qre-market-open-epoch.test.mjs \
    tests/veto-copilot-risk-guardian.test.mjs \
    tests/veto-qre-risk-math.test.mjs \
    tests/veto-multivenue-flow.test.mjs \
    tests/veto-copilot-eye-context.test.mjs \
    tests/veto-qre-context-key-performance.test.mjs \
    tests/veto-copilot-research-session.test.mjs \
    tests/veto-copilot-decision-report.test.mjs \
    tests/veto-copilot-modes-contract.test.mjs \
    tests/veto-eye-event-reaction.test.mjs \
    tests/veto-pcc-ai-handoff.test.mjs \
    tests/veto-qre-market-correlation-integrity.test.mjs \
    tests/veto-portfolio-what-if.test.mjs \
    tests/veto-charts-assistant.test.mjs \
    tests/veto-charts-scenario-watch.test.mjs \
    tests/veto-charts-watch-center.test.mjs \
    tests/veto-watch-archive.test.mjs \
    tests/veto-pinned-hypothesis-archive.test.mjs \
    tests/veto-copilot-chart-context.test.mjs \
    tests/veto-financial-world.test.mjs \
    tests/veto-portfolio-performance.test.mjs \
    tests/decision-memory.test.mjs \
    tests/veto-pcc-membership.test.mjs
  # Build-tool preparation can leave tracked changes in the main checkout.
  copilot_status=0
  run_copilot || copilot_status=$?
  step ai_offline bash docs/veto-ai/run_rc_offline_gate.sh "$actual" node
  [[ -f docs/veto-ai/ordinary_dialogue_gate.test.mjs ]] || { echo 'HOLD: ordinary dialogue fixture suite missing' >&2; exit 1; }
  step ordinary_dialogue_fixture node --experimental-strip-types --test docs/veto-ai/ordinary_dialogue_gate.test.mjs
  step renaissance_provider_preflight node scripts/renaissance-provider-preflight.mjs --self-test
  step renaissance_ai_entry node --test tests/veto-renaissance-ai-entry.test.mjs
  # Run Native + Hybrid and SENTINEL contracts from an exact clean checkout.
  native_checkout="$qa_home/native-node"
  git worktree add --detach --quiet "$native_checkout" "$actual"
  (
    cd "$native_checkout"
    ln -s "$source_root/node_modules" node_modules
    step native_hybrid_node python3 docs/veto-ai/qa/run_native_hybrid_regression.py "$actual" node
    step sentinel_native node --experimental-strip-types --test tests/veto-sentinel-*.test.mjs
  )
  git worktree remove --force "$native_checkout"
  audit_status=0
  step strict_dependency_audit npm run audit:charts:gate || audit_status=$?
  step charts_offline_build_gate npm run qa:charts-v134-candidate:offline
  printf 'UNIFIED_GATE_NOT_RUN sha=%s stage=v132_live_auth_preflight reason=offline_qa\n' "$actual"
  (
    cd mobile
    step mobile_lock npm install --package-lock-only --no-audit --no-fund
    step mobile_dependencies npm ci --no-audit --no-fund
    step mobile_native_tests npm test
    step mobile_offline_build npm run qa:build:offline
    printf 'UNIFIED_GATE_NOT_RUN sha=%s stage=mobile_authenticated_api_acceptance reason=offline_qa\n' "$actual"
    printf 'UNIFIED_GATE_NOT_RUN sha=%s stage=mobile_real_catalog reason=offline_qa\n' "$actual"
  )
  if (( copilot_status != 0 )); then
    exit "$copilot_status"
  fi
  if (( audit_status != 0 )); then
    exit "$audit_status"
  fi
else
  step python_dependencies python -m pip install -r services/veto_research/requirements.txt -r services/helix_execution/requirements.txt pgserver==0.1.4
  step ai_python_offline bash docs/veto-ai/run_rc_offline_gate.sh "$actual" python
  [[ -f services/veto_research/tests/test_document_intake.py ]] || { echo 'HOLD: document intake suite missing' >&2; exit 1; }
  step document_intake python -m unittest discover -s services/veto_research/tests -p test_document_intake.py -v
  step renaissance_native_admission python -m unittest discover -s services/veto_research/tests -p test_renaissance_native_admission.py -v
  step renaissance_commercial_http python -m unittest discover -s services/veto_research/tests -p 'test_commercial_http_*.py' -v
  [[ -f services/veto_research/tests/test_document_gateway.py ]] || { echo 'HOLD: document gateway suite missing' >&2; exit 1; }
  step document_gateway python -m unittest discover -s services/veto_research/tests -p test_document_gateway.py -v
  step sentinel_copilot_boundary python -m unittest discover -s services/veto_research/tests -p 'test_copilot_sentinel_publication.py' -v
  native_checkout="$qa_home/native-python"
  git worktree add --detach --quiet "$native_checkout" "$actual"
  (
    cd "$native_checkout"
    step native_hybrid_python python docs/veto-ai/qa/run_native_hybrid_regression.py "$actual" python
    step sentinel_spot_archive python -m unittest discover -s services/veto_research/tests -p 'test_sentinel_spot_archive*.py' -v
  )
  git worktree remove --force "$native_checkout"
fi
mkdir -p .veto-ai-qa-public
if [[ "$mode" == node && -f "$qa_home/qre-chart-evidence/receipt.json" ]]; then
  mkdir -p .veto-ai-qa-public/qre-chart-fixture
  cp "$qa_home/qre-chart-evidence/"*.png "$qa_home/qre-chart-evidence/receipt.json" .veto-ai-qa-public/qre-chart-fixture/
fi
printf '%s\n' "Offline unified $mode gate completed for $actual. Not a product preview. Live auth, RLS, real source rights and physical device acceptance remain separate." > .veto-ai-qa-public/index.html
printf 'UNIFIED_OFFLINE_GATE_PASS sha=%s mode=%s commercial_release=HOLD\n' "$actual" "$mode"
