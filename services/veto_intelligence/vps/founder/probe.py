"""Read-only loopback acceptance. No tokens, raw provider bodies, orders or backfills."""
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path("/opt/margaryan/veto/services/veto_intelligence/vps")
BASE = "http://127.0.0.1:18080/v3/"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def require(ok):
    if not ok:
        raise ValueError("contract")


def main():
    values = [line.split("=", 1)[1].strip().strip("'\"") for line in (ROOT/".env").read_text().splitlines()
              if line.startswith("VETO_QUANT_INTERNAL_TOKEN=")]
    require(len(values) == 1 and len(values[0]) >= 32)
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())

    def get(path, expected, auth=True):
        req = urllib.request.Request(BASE + path)
        if auth:
            req.add_header("Authorization", "Bearer " + values[0])
        try:
            with client.open(req, timeout=28) as r:
                require(auth and r.status == 200)
                body = json.load(r)
        except urllib.error.HTTPError as e:
            if not auth and e.code == 403:
                print("anonymous 403")
                return
            raise
        require(body["execution_authorized"] is False and body["schema"] == "veto.quant.v3")
        require(body["environment"] == expected)
        return body["data"]

    def recent(ms):
        return isinstance(ms, int) and -3000 <= int(time.time()*1000)-ms <= 45000

    get("markets/BTC", None, False)
    if "--require-health" in sys.argv:
        h = get("health", "HEALTH")
        require(h["ready"] is True and recent(h["checked_ms"]))
    for asset in ("BTC", "ETH"):
        snap = get("markets/"+asset, "OBSERVATION")
        require(snap["mode"] == "INTERNAL" and recent(snap["as_of_ms"]))
        require(all(x["asset"] == asset for x in snap["markets"]))
        live = [x["venue"] for x in snap["markets"] if x["status"] == "LIVE"]
        print(asset, "live candle venues", sorted(live), "of", len(snap["markets"]))
        require(len(live) > 0)
    for kind, environment in (("chart","OBSERVATION"),("history","REPLAY")):
        data = get(kind+"/binance/BTC?timeframe=1h", environment)
        if kind == "history":
            cv = data["coverage"]
            print("history expected/observed/missing",cv["expected"],cv["observed"],cv["missing_count"])
            require(cv["expected"] == cv["observed"] + cv["missing_count"] and cv["observed"] > 0)
            data = data["chart"]
        ctx = data["context"]
        require(data["execution_authorized"] is False and recent(ctx["as_of_ms"]))
        require((ctx["venue"], ctx["asset"], ctx["timeframe"], ctx["license_mode"]) == ("binance","BTC","1h","INTERNAL"))
        bars = data["candles"]
        require(bars and all(b["source_id"] and b["start_ms"] + 3600000 == b["end_ms"]
                             <= b["received_ms"] <= ctx["as_of_ms"] for b in bars))
        require(all(a["end_ms"] < b["end_ms"] for a,b in zip(bars,bars[1:])))
        print(kind, data["status"], "bars",len(bars),"last close",bars[-1]["end_ms"])
        if kind == "chart":
            require(data["status"] == "LIVE" and bars[-1]["end_ms"] == ctx["as_of_ms"]//3600000*3600000)
    providers = get("atlas/providers","OBSERVATION")
    require(recent(providers["as_of_ms"]) and providers["mode"]=="INTERNAL")
    for row in providers["data_provider_registry"]:
        print(row["provider"],row["status"],"received",row["received_ms"],"period",row["period_ms"])
        if row["status"] in ("LIVE","DELAYED"):
            require(0 < row["period_ms"] <= row["received_ms"] <= providers["as_of_ms"] and row["value"] is not None)
    print("execution=false; read-only checks passed")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("FAILED", type(exc).__name__, getattr(exc,"code",""), file=sys.stderr)
        sys.exit(1)
