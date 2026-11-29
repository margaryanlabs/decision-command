#!/usr/bin/env bash
# Local disposable PostgreSQL only; no remote database URL, no production credentials.
set -euo pipefail
if [[ "${VETO_RUN_DISPOSABLE_PG_QA:-}" != true ]]; then
  echo "Explicit VETO_RUN_DISPOSABLE_PG_QA=true required" >&2; exit 2
fi
for command in initdb pg_ctl createdb psql; do command -v "$command" >/dev/null || { echo "$command missing" >&2; exit 2; }; done
if [[ "$(id -u)" == 0 ]]; then echo "Run as a non-root local QA user" >&2; exit 2; fi
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d "${TMPDIR:-/tmp}/veto-g1.XXXXXX")"
chmod 700 "$work"
cleanup() { pg_ctl -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf -- "$work"; }
trap cleanup EXIT
# Ignore inherited PG* configuration. Use only a new private socket and no TCP.
unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGPASSWORD PGPASSFILE PGSERVICE PGSERVICEFILE PGOPTIONS PGSSLMODE
initdb -D "$work/data" -A trust --no-locale >/dev/null
pg_ctl -D "$work/data" -l "$work/postgres.log" -o "-c listen_addresses='' -c unix_socket_directories='$work' -c port=55437" -w start >/dev/null
createdb -h "$work" -p 55437 veto_ai_g1_qa
for f in 001_genesis.sql 002_market_observations_PROPOSED.sql 003_ai_sentinel_watches_PROPOSED.sql 004_contextual_agent_read_PROPOSED.sql 005_ai_observatory_PROPOSED.sql 006_ai_dialogue_PROPOSED.sql; do
  psql -X -v ON_ERROR_STOP=1 -h "$work" -p 55437 -d veto_ai_g1_qa -f "$root/migrations/$f" >/dev/null
done
psql -X -v ON_ERROR_STOP=1 -h "$work" -p 55437 -d veto_ai_g1_qa -f "$root/tests/qa_disposable_genesis_rls.sql"

psql -X -v ON_ERROR_STOP=1 -h "$work" -p 55437 -d veto_ai_g1_qa -f "$root/tests/qa_dialogue_rls.sql"
