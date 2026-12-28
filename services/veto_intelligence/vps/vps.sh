#!/usr/bin/env bash
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }
compose() { docker compose --project-name veto-quant-v3 --env-file .env -f docker-compose.vps.yml "$@"; }
usage() { fail "Usage: ./vps.sh init|preflight|start|health|logs|stop"; }

[[ $# -eq 1 ]] || usage
case "$1" in
  init)
    [[ ! -e .env && ! -L .env ]] || fail "Keeping existing .env"
    command -v openssl >/dev/null || fail "Install openssl first"
    temp=$(mktemp .env.XXXXXXXX)
    trap 'rm -f -- "$temp"' EXIT
    while IFS= read -r line; do
      case "$line" in
        CH_ADMIN_PASSWORD=|CH_WRITER_PASSWORD=|REDIS_PASSWORD=)
          secret=$(openssl rand -hex 24)
          printf '%s%s\n' "$line" "$secret" ;;
        *) printf '%s\n' "$line" ;;
      esac
    done < .env.example > "$temp"
    ln "$temp" .env
    echo "Created .env (0600). Review data rights, set DATA_LICENSE_MODE=INTERNAL and add optional macro keys."
    exit 0 ;;
  start|preflight|health|logs|stop) ;;
  *) usage ;;
esac

[[ -f .env && ! -L .env ]] || fail "Run ./vps.sh init first"
[[ $(stat -c %a .env) = 600 ]] || fail "Use chmod 600 .env"
# Compose reads only the local file for this stack's credentials. Never source it as shell code.
unset CH_ADMIN_PASSWORD CH_WRITER_PASSWORD REDIS_PASSWORD DATA_LICENSE_MODE TWELVE_DATA_API_KEY FRED_API_KEY BEA_API_KEY BLS_API_KEY
command -v docker >/dev/null || fail "Docker Engine and Compose v2 are required"
docker compose version >/dev/null
docker info >/dev/null
compose --profile tools config --quiet
case "$1" in
  stop) compose stop; exit ;;
  logs) compose logs --tail 60 collector macro panel shadow; exit ;;
esac
grep -qx 'DATA_LICENSE_MODE=INTERNAL' .env || fail "Internal data rights must be enabled in .env"
for key in CH_ADMIN_PASSWORD CH_WRITER_PASSWORD REDIS_PASSWORD; do
  grep -Eq "^${key}=[0-9a-f]{48}$" .env || fail "Invalid $key in .env"
done
[[ $(grep -E '^(CH_ADMIN_PASSWORD|CH_WRITER_PASSWORD|REDIS_PASSWORD)=' .env | cut -d= -f2 | sort -u | wc -l) = 3 ]] || fail "Credentials must differ"
[[ $(timedatectl show -p NTPSynchronized --value) = yes ]] || fail "NTP clock not synchronized"

if [[ "$1" != health ]]; then
  compose --profile tools build bootstrap
  compose up -d --wait --wait-timeout 180 clickhouse redis
  compose --profile tools run --rm --no-deps -T bootstrap
fi

rc=0
compose run --rm --no-deps -T collector preflight || rc=1
if [[ "$1" = start ]]; then
  [[ $rc = 0 ]] || fail "Preflight failed. New workers were not started."
  compose up -d --wait --wait-timeout 360 collector macro panel shadow
fi
if [[ "$1" != preflight ]]; then
  compose ps -a
  for worker in clickhouse redis collector macro panel shadow; do
    id=$(compose ps -q "$worker")
    [[ -n "$id" && $(docker inspect -f '{{.State.Health.Status}}' "$id") = healthy ]] || rc=1
  done
  compose run --rm --no-deps -T collector check || rc=1
fi
exit "$rc"
