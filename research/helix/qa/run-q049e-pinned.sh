#!/usr/bin/env bash
# Offline research reproduction, not an execution admission or release gate.
# Requires both exact commits in a trusted local Git object database.
set -euo pipefail
[[ $# == 0 ]] || { echo 'Usage: bash research/helix/qa/run-q049e-pinned.sh' >&2; exit 2; }
source_sha=5a8bd7786af857a0ef29fd59c95ee47c06993ae6
sentinel_sha=91184bf63fe7cd5630cd1e16cc79c1ed2dd3f359
sentinel_path=src/domain/veto-sentinel-release.mjs
root=$(git rev-parse --show-toplevel)
cd "$root"
for sha in "$source_sha" "$sentinel_sha"; do
  git cat-file -e "$sha^{commit}" || { echo "HOLD: exact source commit absent: $sha" >&2; exit 3; }
done
[[ "$(git rev-parse "$source_sha:research")" == fa306cb6624bd3700be1db1491a944c0111693ac ]] || exit 3
[[ "$(git rev-parse "$sentinel_sha:$sentinel_path")" == b9c52369ff391c3d4a8af270bc3f32fc345e7ea3 ]] || exit 3
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/checkout" "$tmp/home" "$tmp/external"
# Export only offline research and its pinned paper simulator dependencies.
# Do not copy the current unified runtime into this fixture.
git archive "$source_sha" research/helix \
  src/domain/veto-helix-paper-input.ts \
  src/domain/veto-helix-paper-simulator.ts \
  src/domain/veto-helix-research.ts | tar -xf - -C "$tmp/checkout"
git show "$sentinel_sha:$sentinel_path" > "$tmp/external/veto-sentinel-release.mjs"
[[ "$(git hash-object --no-filters "$tmp/external/veto-sentinel-release.mjs")" == b9c52369ff391c3d4a8af270bc3f32fc345e7ea3 ]] || exit 3
runner="$tmp/checkout/research/helix/q049e/native-acceptance.mjs"
[[ "$(git hash-object --no-filters "$runner")" == ca3fe353e751c13d16432dc7cd24011f4e6657f5 ]] || exit 3
printf 'HELIX_PINNED_RESEARCH_START source=%s sentinel=%s paperAuthorized=false liveAuthorized=false\n' "$source_sha" "$sentinel_sha"
(
  cd "$tmp/checkout"
  env -i PATH="$PATH" HOME="$tmp/home" CI=true node "$runner" "$tmp/external/veto-sentinel-release.mjs"
)
printf 'HELIX_PINNED_RESEARCH_PASS source=%s currentRuntimeCompatibility=NOT_TESTED paperAuthorized=false liveAuthorized=false\n' "$source_sha"
