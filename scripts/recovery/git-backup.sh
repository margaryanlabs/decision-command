#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ $# != 2 ]]; then echo 'Usage: git-backup.sh <authenticated remote or local mirror> <new destination directory>' >&2; exit 2; fi
source_repo=$1
out=$2
[[ ! -e "$out" ]] || { echo 'Destination must not exist' >&2; exit 2; }
parent=$(dirname -- "$out")
[[ -d "$parent" ]] || { echo 'Destination parent must exist' >&2; exit 2; }
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -- "$out"
git clone --mirror -- "$source_repo" "$work/mirror.git"
git -C "$work/mirror.git" fsck --full
git -C "$work/mirror.git" for-each-ref --format='%(refname) %(objectname)' | LC_ALL=C sort > "$out/refs.txt"
git -C "$work/mirror.git" symbolic-ref -q HEAD > "$out/HEAD.txt" || git -C "$work/mirror.git" rev-parse HEAD > "$out/HEAD.txt"
git -C "$work/mirror.git" bundle create "$work/repository.bundle" --all
git -C "$work/mirror.git" bundle verify "$work/repository.bundle"
git clone --mirror -- "$work/repository.bundle" "$work/restore.git"
git -C "$work/restore.git" fsck --full
git -C "$work/restore.git" for-each-ref --format='%(refname) %(objectname)' | LC_ALL=C sort > "$work/restored-refs.txt"
cmp "$out/refs.txt" "$work/restored-refs.txt"
if [[ $(cat "$out/HEAD.txt") == refs/* ]]; then git -C "$work/restore.git" symbolic-ref HEAD "$(cat "$out/HEAD.txt")"; else git -C "$work/restore.git" update-ref --no-deref HEAD "$(cat "$out/HEAD.txt")"; fi
mv -- "$work/repository.bundle" "$out/repository.bundle"
(cd "$out" && sha256sum repository.bundle refs.txt HEAD.txt > SHA256SUMS && sha256sum -c SHA256SUMS)
printf '%s\n' 'VERIFIED_GIT_BUNDLE_ONLY: excludes LFS payloads, unadvertised refs, databases, secrets, external artifacts and working-tree files.' > "$out/STATUS.txt"
