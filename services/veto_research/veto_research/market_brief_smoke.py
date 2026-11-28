"""Explicit, isolated live-source smoke. Never writes production storage or trades."""
import argparse
import json
import os
from pathlib import Path
from time import monotonic

import httpx

from .market import digest
from .market_brief import SYMBOLS, run
from .objects import FilesystemObjects


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--directory",type=Path,required=True,
                        help="Private disposable local QA directory")
    parser.add_argument("--previous",type=Path,
                        help="JSON receipt from an earlier, separately acquired observation")
    args=parser.parse_args()
    if os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED")!="true":
        parser.error("source approval required")
    args.directory.mkdir(mode=0o700,parents=True,exist_ok=True)
    if args.directory.stat().st_mode & 0o077:
        parser.error("QA directory must not be group/world accessible")
    prior={}
    if args.previous:
        prior=json.loads(args.previous.read_text())
        if set(prior)!=set(SYMBOLS):
            parser.error("previous receipt must cover all pilot instruments")
    store=FilesystemObjects(args.directory/"objects")
    results={}
    with httpx.Client(timeout=8,follow_redirects=False,trust_env=False) as client:
        for symbol in SYMBOLS:
            start=monotonic()
            try:
                result=run(symbol,client=client,objects=store,
                           previous_id=prior.get(symbol))
                artifact=result["artifact_id"]
                raw=result["evidence"]["raw_sha256"]
                if digest(store.get(artifact))!=artifact or digest(store.get(raw))!=raw:
                    raise ValueError("artifact round trip failed")
                results[symbol]=artifact
                print(json.dumps({"symbol":symbol,"status":"PASS","artifact_id":artifact,
                    "raw_sha256":raw,"observation_time_ms":result["evidence"]["observation_time_ms"],
                    "source":result["evidence"]["source"],"bar_count":result["evidence"]["bar_count"],
                    "evolution":result["evolution"]["status"],
                    "total_elapsed_ms":round((monotonic()-start)*1000,2),
                    "llm_calls":0},sort_keys=True),flush=True)
            except (httpx.HTTPError,ValueError,TypeError,KeyError,ArithmeticError,OSError) as exc:
                print(json.dumps({"symbol":symbol,"status":"FAILED","error_type":type(exc).__name__}),flush=True)
    if set(results)!=set(SYMBOLS):
        raise SystemExit(1)
    import uuid
    receipt=args.directory/("receipt-"+uuid.uuid4().hex+".json")
    with receipt.open("x") as handle:
        os.chmod(receipt,0o600)
        json.dump(results,handle,sort_keys=True)
    print(json.dumps({"receipt":str(receipt),"status":"ALL_THREE_PASS"}))


if __name__=="__main__":
    main()
