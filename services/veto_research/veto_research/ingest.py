"""Operator ingestion of licensed Binance data and verified decision projections."""
import argparse
from datetime import UTC, datetime
import json
from pathlib import Path
from uuid import UUID

import httpx
from psycopg.types.json import Jsonb

from . import db
from .market import canonical, digest, fetch_binance_funding, fetch_binance_months, instrument, make_snapshot, normalize_klines
from .objects import configured_objects


def register_dataset(conn, objects, manifest, binaries):
    for label, value in binaries.items():
        if objects.put(value) != manifest["objects"][label]:
            raise ValueError("storage returned a different object checksum")
    conn.execute("insert into genesis.datasets(id,manifest) values(%s,%s) on conflict (id) do nothing",
                 (manifest["id"], Jsonb(manifest)))


def record_decision(conn, event):
    fields = ("actor","source_id","observed_at","available_at","symbol","interval","mode","verdict",
              "reason_code","regime","evidence_hash")
    if set(event) != set(fields):
        raise ValueError("expected only the allowlisted receipt fields")
    obs = datetime.fromisoformat(event["observed_at"])
    avail = datetime.fromisoformat(event["available_at"])
    if obs.tzinfo is None or avail.tzinfo is None or avail > datetime.now(UTC):
        raise ValueError("receipt timestamps must be observed and time-zoned")
    args = (UUID(event["actor"]), event["source_id"], obs, avail, *(event[key] for key in fields[4:]))
    if not isinstance(event["source_id"],str) or not 1 <= len(event["source_id"]) <= 128:
        raise ValueError("invalid source receipt ID")
    inserted = conn.execute("""
        insert into genesis.decision_receipts(actor,source_id,observed_at,available_at,symbol,interval,mode,
          verdict,reason_code,regime,evidence_hash)
        values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) on conflict(actor,source_id) do nothing
        returning source_id
    """,args).fetchone()
    if not inserted:
        stored = conn.execute("""
           select actor,source_id,observed_at,available_at,symbol,interval,mode,verdict,reason_code,regime,evidence_hash
           from genesis.decision_receipts where actor=%s and source_id=%s
        """, args[:2]).fetchone()
        if tuple(stored[k] for k in fields) != args:
            raise ValueError("an immutable decision receipt conflicts with the input")


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("reproduce", "archive"):
        action = sub.add_parser(name)
        action.add_argument("--symbol", required=True)
        action.add_argument("--market", required=True)
        action.add_argument("--interval", required=True)
        action.add_argument("--funding-step-ms", type=int)
        if name == "reproduce":
            action.add_argument("--input", required=True, type=Path)
        else:
            action.add_argument("--months", nargs="+", required=True)
            action.add_argument("--funding-input", type=Path)
    receipts = sub.add_parser("receipts")
    receipts.add_argument("--input", required=True, type=Path)
    args = parser.parse_args()
    if args.command == "receipts":
        entries = json.loads(args.input.read_text())
        if not isinstance(entries,list) or len(entries)>500:
            raise ValueError("pass at most 500 verified receipt projections")
        with db.session() as conn:
            for event in entries:
                record_decision(conn,event)
        print(f"accepted {len(entries)} receipt projections")
        return
    instrument(args.symbol,args.market,args.interval)
    if args.command == "reproduce":
        raw = json.loads(args.input.read_bytes())[args.symbol]
        klines, funding = raw["klines"],raw["funding"]
        sources = [{"kind":"recorded_binance_response","sha256":digest(canonical(raw))}]
    else:
        with httpx.Client(timeout=18,follow_redirects=False) as client:
            klines, sources = fetch_binance_months(client,symbol=args.symbol,market=args.market,
                                                  interval=args.interval,months=args.months)
            if args.funding_input:
                funding = json.loads(args.funding_input.read_bytes())
                sources.append({"kind":"recorded_binance_funding_response","sha256":digest(canonical(funding))})
            elif args.market == "usdm":
                bars=normalize_klines(klines,args.interval)
                funding, receipts=fetch_binance_funding(client,symbol=args.symbol,start_ms=bars[0][0],stop_ms=bars[-1][1])
                sources.extend(receipts)
            else:
                funding=[]
    manifest, binaries = make_snapshot(symbol=args.symbol,market=args.market,interval=args.interval,
                                      klines=klines,funding=funding,sources=sources,funding_step_ms=args.funding_step_ms)
    with db.session() as conn:
        register_dataset(conn,configured_objects(),manifest,binaries)
    print(canonical(manifest).decode())


if __name__ == "__main__":
    main()
