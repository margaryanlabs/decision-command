#!/usr/bin/env bash
# Offline subset only. Does not certify the full Research or Charts release.
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
node --experimental-strip-types --test \
  tests/veto-bounded-evidence.test.mjs \
  tests/veto-telegram-request-boundary.test.mjs
cd services/veto_research
for module in test_authenticated_hybrid_runtime.py test_benchmark_boundary.py test_unified_intelligence_policy.py; do
  PYTHONPATH=. python -m unittest discover -s tests -p "$module" -v
done
printf '%s\n' 'VETO_AI_BOUNDARY_SUBSET_PASS (not production certification)'
