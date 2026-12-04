"""Opt-in hosted acceptance of Binance archives, job leases and evidence."""
import json
import os
import sys
from time import monotonic, sleep
from uuid import UUID, uuid5

from fastapi.testclient import TestClient
import httpx

from . import db
from .api import app
from .ingest import register_dataset
from .market import BINANCE_PUBLIC_DATA, canonical, digest, fetch_binance_months, make_snapshot
from .objects import configured_objects

SYMBOLS = ("BTCUSDT", "ETHUSDT")
MONTHS = ["2025-01", "2025-02"]
START_MS = 1_735_689_600_000
BAR_COUNT = 59 * 24
ACTOR = UUID("b75d1b7a-dfe5-4d66-95ca-c2f15f076d14")


def seed():
    objects = configured_objects()
    with httpx.Client(timeout=18, follow_redirects=False, trust_env=False) as client:
        for symbol in SYMBOLS:
            klines, sources = fetch_binance_months(client, symbol=symbol, market="spot", interval="1h", months=MONTHS)
            manifest, binaries = make_snapshot(symbol=symbol, market="spot", interval="1h", klines=klines,
                                               funding=[], sources=sources)
            if manifest["bars"] != BAR_COUNT or manifest["start_ms"] != START_MS:
                raise ValueError("acceptance archive coverage differs")
            checksum = manifest["objects"]["bars"]
            if objects.put(binaries["bars"]) != checksum or objects.get(checksum) != binaries["bars"]:
                raise ValueError("acceptance storage round trip failed")
            with db.session() as conn:
                register_dataset(conn, objects, manifest, binaries)
            print("genesis_acceptance_archive", symbol, manifest["id"], flush=True)


def datasets():
    with db.session() as conn:
        entries = conn.execute("""
            select id, manifest from genesis.datasets
            where manifest->>'market'='spot' and manifest->>'interval'='1h'
              and manifest->'start_ms'=to_jsonb(%s::bigint) and manifest->'bars'=to_jsonb(%s::int)
              and manifest->>'symbol'=any(%s) order by id
        """, (START_MS, BAR_COUNT, list(SYMBOLS))).fetchall()
    matched = {}
    for entry in entries:
        manifest = entry["manifest"]
        symbol = manifest["symbol"]
        expected = [f"{BINANCE_PUBLIC_DATA}/spot/monthly/klines/{symbol}/1h/{symbol}-1h-{m}.zip"
                    for m in MONTHS]
        if [source.get("url") for source in manifest["sources"]] == expected:
            matched[symbol] = entry["id"]
    return matched


def verify():
    deadline = monotonic() + 120
    snapshots = datasets()
    while len(snapshots) < len(SYMBOLS) and monotonic() < deadline:
        sleep(2)
        snapshots = datasets()
    if len(snapshots) != len(SYMBOLS):
        raise RuntimeError("acceptance datasets were not registered")

    pending = {}
    with TestClient(app) as client:
        if client.get("/v1/workspace").status_code != 404:
            raise RuntimeError("unauthenticated workspace read succeeded")
        client.headers.update({"Authorization": "Bearer " + os.environ["VETO_RESEARCH_GATEWAY_TOKEN"],
                               "X-Veto-Actor": str(ACTOR)})
        for symbol, dataset_id in snapshots.items():
            body = {"dataset_id": dataset_id, "kind": "wait_study", "confirmed": True,
                    "request_key": str(uuid5(ACTOR, dataset_id)),
                    "hypothesis": "Measure the effect of the high-volatility WAIT policy on observed Binance spot bars."}
            response = client.post("/v1/research/jobs", json=body)
            response.raise_for_status()
            job_id = response.json()["id"]
            duplicate = client.post("/v1/research/jobs", json=body)
            duplicate.raise_for_status()
            if duplicate.json()["id"] != job_id:
                raise RuntimeError("acceptance job was duplicated")
            pending[job_id] = symbol

        deadline = monotonic() + 90
        while pending and monotonic() < deadline:
            response = client.get("/v1/workspace")
            response.raise_for_status()
            for job in response.json()["jobs"]:
                if job["id"] not in pending or job["status"] in {"queued", "running"}:
                    continue
                if job["status"] != "complete":
                    raise RuntimeError(f"hosted WAIT job failed: {job['failure_code']}")
                evidence = job["evidence"]
                passport = {key: value for key, value in evidence.items() if key != "passport_hash"}
                symbol = pending.pop(job["id"])
                if evidence["scope"]["symbol"] != symbol or digest(canonical(passport)) != evidence["passport_hash"]:
                    raise ValueError("hosted Evidence Passport does not match the result")
                print("genesis_acceptance_wait", json.dumps({
                    "symbol": symbol, "job": job["id"], "dataset": evidence["dataset_id"],
                    "passport": evidence["passport_hash"], "artifact": evidence["artifact_hash"],
                    "windows": len(evidence["summary"]["windows"]),
                }, separators=(",", ":")), flush=True)
            if pending:
                sleep(2)
    if pending:
        raise RuntimeError("hosted WAIT jobs did not complete")


if __name__ == "__main__":
    {"seed": seed, "verify": verify}[sys.argv[1]]()
