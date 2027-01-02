#!/usr/bin/env bash
# Run with bash from a clean git archive. Leave the active checkout and its .env untouched.
set -euo pipefail
set +x
umask 077
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
active=/opt/margaryan/veto/services/veto_intelligence/vps
secrets=/etc/veto-quant-v3
reader=$secrets/reader.env
cd "$active"
[[ $EUID == 0 && -f .env && ! -L .env && $(stat -c %a .env) == 600 ]]
unset VETO_QUANT_INTERNAL_TOKEN CH_QUANT_READER_PASSWORD CH_WRITER_PASSWORD CH_ADMIN_PASSWORD REDIS_PASSWORD DATA_LICENSE_MODE COMPOSE_PROFILES
base=(docker compose --project-name veto-quant-v3 --env-file "$active/.env" -f "$active/docker-compose.vps.yml")
old() { "${base[@]}" -f "$active/docker-compose.api.yml" "$@"; }
candidate() { "${base[@]}" --env-file "$reader" -f "$here/compose.yml" "$@"; }
sql() {
  "${base[@]}" exec -T clickhouse sh -ec 'export CLICKHOUSE_PASSWORD; exec clickhouse-client --user "$CLICKHOUSE_USER" --database veto --multiquery'
}
previous() {
  docker image inspect veto-quant-api:local >/dev/null
  old config --quiet
  old up -d --no-deps --pull never quant-api
}
case "${1:-}" in
  check) python3 "$here/probe.py"; exit ;;
  rollback) previous; exit ;;
  stage|activate) ;;
  *) echo 'Use check, stage, activate or rollback'; exit 2 ;;
esac
grep -qx DATA_LICENSE_MODE=INTERNAL .env
grep -q '^VETO_QUANT_INTERNAL_TOKEN=.' .env
old config --quiet
docker image inspect veto-quant-api:local >/dev/null
[[ -n $("${base[@]}" ps -q clickhouse) ]]
if [[ $1 == stage ]]; then
  docker build -f "$here/Dockerfile" -t veto-quant-api:founder-p0 "$here/../.."
  install -d -m 700 "$secrets"
  if [[ ! -e $reader && ! -L $reader ]]; then
    [[ $(sql <<<"SELECT count() FROM system.users WHERE name='veto_quant_reader'") == 0 ]] || { echo 'Existing reader needs review'; exit 1; }
    (set -o noclobber; printf 'CH_QUANT_READER_PASSWORD=%s\n' "$(openssl rand -hex 32)" > "$reader")
  fi
  [[ ! -L $reader && $(stat -c %a "$reader") == 600 ]]
  grep -Eq '^CH_QUANT_READER_PASSWORD=[0-9a-f]{64}$' "$reader"
  digest=$(cut -d= -f2 "$reader" | tr -d '\n' | sha256sum | cut -d' ' -f1)
  if [[ $(sql <<<"SELECT count() FROM system.users WHERE name='veto_quant_reader'") == 0 ]]; then
    sql <<SQL
CREATE USER veto_quant_reader IDENTIFIED WITH sha256_hash BY '$digest' SETTINGS readonly = 1, max_execution_time = 8, max_memory_usage = 268435456;
GRANT SELECT ON veto.normalized_observations TO veto_quant_reader;
GRANT SELECT ON veto.quant_macro TO veto_quant_reader;
GRANT SELECT ON veto.quant_sleeve_hours TO veto_quant_reader;
SQL
  fi
fi
[[ -f $reader && ! -L $reader && $(stat -c %a "$reader") == 600 ]]
[[ $(sql <<<"SELECT count() FROM system.role_grants WHERE user_name='veto_quant_reader'") == 0 ]]
[[ $(sql <<<"SELECT count() FROM system.grants WHERE user_name='veto_quant_reader' AND (access_type!='SELECT' OR ifNull(database,'')!='veto' OR ifNull(table,'') NOT IN ('normalized_observations','quant_macro','quant_sleeve_hours') OR grant_option=1)") == 0 ]]
candidate config --quiet
# No host port and no other service starts during the test.
candidate run --rm -T --no-deps --entrypoint python quant-api - <<'PY'
import asyncio, httpx, os
from veto_intelligence.quant_v3.api import app
async def run():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url="http://local") as c:
        assert (await c.get("/v3/health")).status_code == 403
        c.headers["Authorization"] = "Bearer " + os.environ["VETO_QUANT_INTERNAL_TOKEN"]
        r = await c.get("/v3/health")
        assert r.status_code == 200 and r.json()["data"]["ready"] is True
        assert (await c.get("/v3/atlas/providers")).status_code == 200
        assert (await c.get("/v3/history/binance/BTC?timeframe=1h&bars=24")).status_code == 200
        print("Candidate DB read and authorization passed")
asyncio.run(run())
PY
[[ $1 == activate ]] || exit 0
if ! candidate up -d --no-deps --pull never --wait --wait-timeout 100 quant-api || ! python3 "$here/probe.py" --require-health; then
  echo 'Candidate failed. Restoring original API.'
  previous
  exit 1
fi
