#!/usr/bin/env bash
# Repeat the frozen-source VETO ZERO research locally; no network or paid services.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
SOURCE_DIR="research/veto_zero/frozen_sources/2026-11-01T100000Z"
DEST="${1:-.veto-zero/replay-20261101}"

if [[ ! -f "$SOURCE_DIR/manifest.json" || ! -f "$SOURCE_DIR/walkforward_js_crosscheck.json" ]]; then
  printf 'VETO ZERO: frozen evidence files missing from this checkout\n' >&2
  exit 2
fi
if [[ -e "$DEST" ]]; then
  printf 'VETO ZERO: refusing to overwrite existing evidence: %s\n' "$DEST" >&2
  exit 2
fi
mkdir -p .veto-zero
STAGE="$(mktemp -d .veto-zero/.stage-frozen-XXXXXXXX)"
cleanup() { [[ -d "$STAGE" ]] && rm -rf -- "$STAGE"; }
trap cleanup EXIT

export PYTHONPATH="services/veto_intelligence${PYTHONPATH:+:$PYTHONPATH}"
# Fail closed BEFORE tests or model fitting: a self-consistent synthetic copy
# is not the original 2026-11-01 GitHub market archive.
python3 -m veto_intelligence.offline_real_archive_gate \
  --archive-dir "$SOURCE_DIR" > "$STAGE/source-pin.json"
python3 -m unittest discover -s services/veto_intelligence/tests -p 'test_offline_*.py' -v \
  > "$STAGE/tests.stdout.log" 2> "$STAGE/tests.stderr.log" || {
    cat "$STAGE/tests.stderr.log" >&2
    printf 'VETO ZERO: tests failed, no evidence bundle published\n' >&2
    exit 2
  }
python3 -m veto_intelligence.offline_reproduce \
  --archive-dir "$SOURCE_DIR" --out "$STAGE/holdout.json" --bootstrap-draws 300 \
  > "$STAGE/holdout.stdout.json"
python3 -m veto_intelligence.offline_walk_forward \
  --input-dir "$SOURCE_DIR" --out "$STAGE/walkforward-python.json" \
  > "$STAGE/walkforward.stdout.json"
python3 -m veto_intelligence.offline_parity \
  --python "$STAGE/walkforward-python.json" \
  --js "$SOURCE_DIR/walkforward_js_crosscheck.json" \
  --archive-dir "$SOURCE_DIR" \
  --out "$STAGE/parity.json" > "$STAGE/parity.stdout.json"
python3 -m veto_intelligence.offline_research_gate \
  --diagnostic "$SOURCE_DIR/walkforward_js_crosscheck.json" \
  --archive-dir "$SOURCE_DIR" --out "$STAGE/governance.json" \
  > "$STAGE/governance.stdout.json"
python3 - "$STAGE" <<'PY'
import json, sys
from pathlib import Path
p = Path(sys.argv[1])
held = json.loads((p / "holdout.json").read_text())
walk = json.loads((p / "walkforward-python.json").read_text())
gate = json.loads((p / "governance.json").read_text())
parity = json.loads((p / "parity.json").read_text())
if held.get("validated_alpha") or held.get("production_trading_enabled"):
    raise SystemExit("Research holdout incorrectly claims production authority")
if walk.get("validated_alpha") or walk.get("trading_enabled"):
    raise SystemExit("Research walk-forward incorrectly claims production authority")
if gate.get("trading_admission") != "DENIED" or gate.get("model_promotion_allowed") is not False:
    raise SystemExit("Research governance did not reject trading admission")
if parity.get("parity") != "PASS_WITHIN_1E-7" or parity.get("trading_admission") != "DENIED":
    raise SystemExit("Cross-engine research parity did not pass")
print("VETO ZERO frozen research package: complete, historical research only")
PY
mkdir -p "$(dirname "$DEST")"
if [[ -e "$DEST" ]]; then
  printf 'VETO ZERO: output destination appeared during run, refusing overwrite\n' >&2
  exit 2
fi
mv -- "$STAGE" "$DEST"
trap - EXIT
printf 'VETO ZERO: reproducible research evidence stored in %s\n' "$DEST"
