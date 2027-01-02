#!/usr/bin/env bash
# Bounded, additive import into the existing observation journal.
# A local logical checkpoint protects the rows in scope. It is not off-host DR.
set -euo pipefail
set +x
umask 077

[[ $EUID == 0 && ${1:-} == "--apply" ]] || { echo 'Run as root with --apply'; exit 2; }
cd /opt/margaryan/veto
rev=1cd6fb97af2a7b10dce54ec4ca426f273b979c7c
file=services/veto_intelligence/veto_intelligence/quant_v3/backfill_hourly.py
git cat-file -e "$rev:$file"
[[ $(docker inspect -f '{{.State.Health.Status}}' veto-quant-v3-quant-api-1) == healthy ]]
[[ $(docker inspect -f '{{.State.Health.Status}}' veto-quant-v3-clickhouse-1) == healthy ]]
[[ $(docker inspect -f '{{.State.Health.Status}}' veto-quant-v3-collector-1) == healthy ]]
install -d -m 700 /var/backups/veto-quant
exec 9>/var/backups/veto-quant/history-import.lock
flock -n 9 || { echo 'Another import in progress'; exit 1; }
dir=$(mktemp -d /var/backups/veto-quant/history.XXXXXXXX)
echo "Local checkpoint: $dir"
cutoff=$(( $(date +%s%3N) - 300000 ))
[[ $cutoff -gt 0 ]]
sql(){
    docker exec veto-quant-v3-clickhouse-1 sh -ec \
      'export CLICKHOUSE_PASSWORD; exec clickhouse-client --user "$CLICKHOUSE_USER" --database veto --query "$1"' _ "$1"
}
where="schema_version='veto.quant.observation.v1' AND provider='binance' AND venue='binance' AND observation_type='quant.candle.1h' AND ingestion_ts<=fromUnixTimestamp64Milli($cutoff)"
# The collector can continue. Each export is a logical SELECT, not a copy of
# live ClickHouse parts. Count and verify both protected streams before import.
for table in raw_observations normalized_observations; do
    sql "SHOW CREATE TABLE veto.$table FORMAT TSVRaw" > "$dir/$table.sql"
    [[ -s "$dir/$table.sql" ]]
    expected=$(sql "SELECT count() FROM veto.$table WHERE $where")
    [[ $expected =~ ^[0-9]+$ && $expected -gt 0 ]]
    sql "SELECT * FROM veto.$table WHERE $where FORMAT JSONEachRow" | gzip -1 > "$dir/$table.jsonl.gz"
    gzip -t "$dir/$table.jsonl.gz"
    rows=$(gzip -dc "$dir/$table.jsonl.gz" | wc -l)
    [[ $rows -eq $expected ]] || { echo "Checkpoint row count mismatch: $table"; exit 1; }
    echo "$table checkpoint rows=$rows"
done
printf 'cutoff_ms=%s\nsource_revision=%s\n' "$cutoff" "$rev" > "$dir/checkpoint.txt"
(cd "$dir"; sha256sum -- *.sql *.jsonl.gz checkpoint.txt > SHA256SUMS; sha256sum -c SHA256SUMS)
echo "Local logical checkpoint verified. No off-site restore test."

# Take the identical fixed-cutoff replay on both sides of the import.
coverage(){
    docker exec -i veto-quant-v3-quant-api-1 python - "$1" <<'PY'
import hashlib
import json
import os
import sys
from urllib.request import Request, build_opener, ProxyHandler, HTTPRedirectHandler

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

opener = build_opener(ProxyHandler({}), NoRedirect())
cutoff = sys.argv[1]
rows = []
for asset in ("BTC", "ETH"):
    url = f"http://127.0.0.1:8080/v3/history/binance/{asset}?timeframe=1h&bars=300"
    if cutoff != "current":
        url += "&as_of_ms=" + str(int(cutoff))
    req = Request(url, headers={"Authorization": "Bearer " + os.environ["VETO_QUANT_INTERNAL_TOKEN"]})
    with opener.open(req, timeout=20) as response:
        payload = json.load(response)
    assert payload["schema"] == "veto.quant.v3"
    assert payload["environment"] == "REPLAY" and payload["execution_authorized"] is False
    data = payload["data"]
    chart = data["chart"]
    ctx = chart["context"]
    assert data["execution_authorized"] is False and chart["execution_authorized"] is False
    assert (ctx["venue"],ctx["asset"],ctx["timeframe"],ctx["license_mode"]) == ("binance",asset,"1h","INTERNAL")
    assert cutoff == "current" or ctx["as_of_ms"] == int(cutoff)
    cv = data["coverage"]
    assert cv["expected"] == 300 and cv["observed"] + cv["missing_count"] == 300
    candles = chart["candles"]
    assert all(b["end_ms"] <= b["received_ms"] <= ctx["as_of_ms"] for b in candles)
    if cutoff != "current":
        assert all(not b["source_id"].startswith("backfill:") or b["received_ms"] <= int(cutoff) for b in candles)
    rows.append({"asset": asset, "expected": 300, "observed": cv["observed"],
                 "missing": cv["missing_count"],
                 "backfill_rows_in_chart": sum(b["source_id"].startswith("backfill:") for b in candles),
                 "candle_digest": hashlib.sha256(json.dumps(candles,sort_keys=True,separators=(",",":")).encode()).hexdigest(),
                 "execution_authorized": False})
print(json.dumps(rows, sort_keys=True))
PY
}
coverage "$cutoff" > "$dir/replay-before.json"
echo 'Applying verified missing historical candle receipts (BTC/ETH only)'
git show "$rev:$file" | docker exec -i veto-quant-v3-collector-1 python - --apply
coverage "$cutoff" > "$dir/replay-after.json"
if ! cmp -s "$dir/replay-before.json" "$dir/replay-after.json"; then
    echo 'Fixed-cutoff replay differs; review receipt clocks before any further import.'
    exit 1
fi
echo 'Fixed-cutoff replay unchanged.'
coverage current | tee "$dir/current-coverage.json"
echo 'Import finished; assess remaining gaps from observed/missing fields.'
