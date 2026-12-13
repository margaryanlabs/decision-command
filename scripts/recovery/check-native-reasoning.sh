#!/usr/bin/env bash
# Synthetic deterministic coverage only; does not certify production or financial skill.
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root/services/veto_research"
for module in test_financial_reasoning.py test_model_gateway.py test_native_dev_benchmark.py; do
  PYTHONPATH=. python -m unittest discover -s tests -p "$module" -v
done
PYTHONPATH=. python - <<'PY'
from veto_research.native_dev_benchmark import run
r = run()
assert (r['cases'], r['native_calls'], r['passed']) == (81, 162, 81)
assert all(x['structured_locale_parity'] for x in r['outcomes'])
assert r['independent_holdout_verified'] is False and r['competitor_scores'] is None
print('VETO_NATIVE_SYNTHETIC_GATE_PASS 81/81 cases 162 calls; not production certification')
PY
