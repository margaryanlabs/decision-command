#!/usr/bin/env bash
# Offline contract tests; not full database or API acceptance.
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root/services/veto_research"
for module in test_unified_dialogue.py test_unified_runtime.py test_operator_boundary.py; do
  PYTHONPATH=. python -m unittest discover -s tests -p "$module" -v
done
printf '%s\n' 'VETO_DIALOGUE_AUTHORIZATION_SUBSET_PASS (not production certification)'
