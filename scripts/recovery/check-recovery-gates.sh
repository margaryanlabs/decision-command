#!/usr/bin/env bash
# Combined offline gates only; no release approval or deployment.
set -euo pipefail
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
for gate in check-ai-boundaries.sh check-native-reasoning.sh check-dialogue-authorization.sh; do
  bash "$here/$gate"
done
printf '%s\n' 'VETO_RECOVERY_OFFLINE_GATES_PASS (not production certification)'
