#!/usr/bin/env bash
# Restore only a recent main-branch Financial Frontier worker artifact.
# A GitHub artifact is an ephemeral continuity cache, NOT durable storage.
set -Eeuo pipefail

: "${GITHUB_REPOSITORY:?GitHub repository required}"
: "${GITHUB_REPOSITORY_ID:?GitHub repository identity required}"
: "${GITHUB_RUN_ID:?Current workflow run identity required}"
: "${GH_TOKEN:?Read-only GitHub Actions token required}"

workdir="$(mktemp -d)"
trap 'rm -rf "${workdir}"' EXIT

# GitHub API fetch failure is fatal: never silently reset research history.
gh api -H "Accept: application/vnd.github+json" \
  "repos/${GITHUB_REPOSITORY}/actions/artifacts?name=financial-frontier-checkpoint&per_page=100" \
  > "${workdir}/artifacts.json"

candidate="$(python - "${workdir}/artifacts.json" <<'PY'
import json, os, sys
from pathlib import Path
document = json.loads(Path(sys.argv[1]).read_text())
current = int(os.environ["GITHUB_RUN_ID"])
repo = int(os.environ["GITHUB_REPOSITORY_ID"])
eligible = []
for candidate in document.get("artifacts", []):
    run = candidate.get("workflow_run") or {}
    if (candidate.get("name") == "financial-frontier-checkpoint"
            and candidate.get("expired") is False
            and run.get("head_branch") == "main"
            and run.get("head_repository_id") == repo
            and run.get("id") != current
            and isinstance(candidate.get("id"), int)
            and isinstance(candidate.get("size_in_bytes"), int)
            and candidate["size_in_bytes"] <= 38_000_000
            and isinstance(run.get("id"), int)):
        eligible.append(candidate)
if eligible:
    last = max(eligible, key=lambda x: (x.get("created_at") or "", x["id"]))
    print(str(last["id"]) + " " + str(last["workflow_run"]["id"]))
PY
)"

if [[ -z "${candidate}" ]]; then
  # A missing or expired artifact AFTER a previously started scientific run
  # is NOT the first bootstrap. Fail closed rather than reset history.
  gh api -H "Accept: application/vnd.github+json" \
    "repos/${GITHUB_REPOSITORY}/actions/workflows/financial-frontier-daily-worker.yml/runs?branch=main&per_page=100" \
    > "${workdir}/previous-runs.json"
  python - "${workdir}/previous-runs.json" <<'PY'
import json, os, sys
from pathlib import Path
doc = json.loads(Path(sys.argv[1]).read_text())
current = int(os.environ["GITHUB_RUN_ID"])
older = [
    run for run in doc.get("workflow_runs", [])
    if run.get("id") != current
       and run.get("head_branch") == "main"
       and run.get("event") in ("schedule", "workflow_dispatch")
       and run.get("conclusion") not in ("startup_failure", None)
]
if older:
    raise SystemExit(
        "REFUSED: prior research workflow exists but no eligible valid checkpoint. "
        "Recover archived evidence manually; never restart scientific memory silently."
    )
PY
  echo "FIRST BOOTSTRAP: no prior runnable worker and no checkpoint archive."
  echo "NOTE: Ephemeral 14-day artifacts are NOT durable scientific storage."
  exit 0
fi

read -r artifact_id source_run_id <<< "${candidate}"
[[ "${artifact_id}" =~ ^[0-9]+$ && "${source_run_id}" =~ ^[0-9]+$ ]] || exit 1

# The artifact must originate from this exact reviewed research workflow.
gh api -H "Accept: application/vnd.github+json" \
  "repos/${GITHUB_REPOSITORY}/actions/runs/${source_run_id}" > "${workdir}/run.json"
python - "${workdir}/run.json" <<'PY'
import json, sys
from pathlib import Path
run = json.loads(Path(sys.argv[1]).read_text())
expected = ".github/workflows/financial-frontier-daily-worker.yml"
if (run.get("path") != expected or run.get("head_branch") != "main"
        or run.get("event") not in ("schedule", "workflow_dispatch")):
    raise SystemExit("REFUSED: prior checkpoint did not originate from approved workflow")
PY

gh api "repos/${GITHUB_REPOSITORY}/actions/artifacts/${artifact_id}/zip" \
  > "${workdir}/outer.zip"
# Read ONLY the exact nested checkpoint in bounded chunks; do not run
# unzip -p on an unchecked archive, which can decompress an oversized file.
python - "${workdir}/outer.zip" "${workdir}/research-checkpoint.zip" <<'PY'
import shutil, sys, zipfile
from pathlib import Path
outer, output = map(Path, sys.argv[1:])
if outer.stat().st_size > 38_000_000:
    raise SystemExit("REFUSED: oversized workflow artifact ZIP")
with zipfile.ZipFile(outer) as archive:
    members = archive.infolist()
    valid = [m for m in members if m.filename == "research-checkpoint.zip"]
    if len(members) != 1 or len(valid) != 1 or not 100 <= valid[0].file_size <= 35_000_000:
        raise SystemExit("REFUSED: malformed or excessive nested checkpoint payload")
    with archive.open(valid[0]) as source, output.open("xb") as sink:
        length = 0
        while block := source.read(256 * 1024):
            length += len(block)
            if length > 35_000_000:
                raise SystemExit("REFUSED: checkpoint decompression ceiling exceeded")
            sink.write(block)
PY
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  checkpoint-restore --archive "${workdir}/research-checkpoint.zip"
echo "Verified a previous main-branch research checkpoint from workflow run ${source_run_id}."
echo "This is continuity from a short-lived Actions artifact, NOT proof of permanent storage or scientific replication."
