#!/usr/bin/env bash
# Existing QA only. No deployment, feature flags, production credentials or approval.
set -euo pipefail
[[ $# == 2 && "$1" =~ ^[0-9a-f]{40}$ && "$2" =~ ^(node|python)$ ]] || exit 2
cd "$(git rev-parse --show-toplevel)"
actual=$(git rev-parse HEAD)
[[ "$actual" == "$1" ]] || { echo 'HOLD: checkout revision mismatch' >&2; exit 3; }
mode=$2
qa_home=$(mktemp -d)
trap 'rm -rf "$qa_home"' EXIT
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
# Receipt-only publication; never publish application bundles or private research artifacts.
rm -rf .veto-ai-qa-public
printf 'UNIFIED_GATE_START sha=%s mode=%s\n' "$actual" "$mode"
if [[ "$mode" == node ]]; then
  step npm_ci npm ci --no-audit --no-fund
  # The CoPilot benchmark checks tracked content against the committed revision.
  # Run it before other stages regenerate tracked routes.
  copilot_status=0
  step copilot_full_browser node scripts/veto-copilot-qa.mjs --browser || copilot_status=$?
  step ai_offline bash docs/veto-ai/run_rc_offline_gate.sh "$actual" node
  step strict_dependency_audit npm run audit:charts:gate
  step charts_offline_build_gate npm run qa:charts-v134-candidate:offline
  printf 'UNIFIED_GATE_NOT_RUN sha=%s stage=v132_live_auth_preflight reason=offline_qa\n' "$actual"
  (
    cd mobile
    step mobile_lock npm install --package-lock-only --no-audit --no-fund
    step mobile_dependencies npm ci --no-audit --no-fund
    step mobile_native_tests npm test
    step mobile_original_build npm run build
  )
  if (( copilot_status != 0 )); then
    exit "$copilot_status"
  fi
else
  step python_dependencies python -m pip install -r services/veto_research/requirements.txt
  step ai_python_offline bash docs/veto-ai/run_rc_offline_gate.sh "$actual" python
  step sentinel_copilot_boundary python -m unittest discover -s services/veto_research/tests -p 'test_copilot_sentinel_publication.py' -v
fi
mkdir -p .veto-ai-qa-public
printf '%s\n' "Offline unified $mode gate completed for $actual. Not a product preview. Live auth, RLS, real source rights and physical device acceptance remain separate." > .veto-ai-qa-public/index.html
printf 'UNIFIED_OFFLINE_GATE_PASS sha=%s mode=%s commercial_release=HOLD\n' "$actual" "$mode"
