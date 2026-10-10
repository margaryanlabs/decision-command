"""Offline read-only local JSONL L2 replay. Does not call APIs or trading services."""
from __future__ import annotations
import argparse
from dataclasses import asdict
from hashlib import sha256
import json
from pathlib import Path
from .replay import BookRebuilder,ResearchProtocol,ProtocolError

def main()->None:
    a=argparse.ArgumentParser(description="E1B full-depth Bybit replay (not market evidence)")
    a.add_argument("--jsonl",type=Path,required=True)
    a.add_argument("--source",required=True)
    a.add_argument("--source-type",required=True,choices=("synthetic","historical-unverified"))
    a.add_argument("--max-rows",type=int,default=5_000_000)
    opt=a.parse_args()
    if opt.max_rows<=0:a.error("Invalid max-rows")
    raw=opt.jsonl.read_bytes()
    h=sha256(raw).hexdigest()
    book=BookRebuilder();protocol=ResearchProtocol()
    accepted=rejected=n=0
    for line in raw.splitlines():
        if not line.strip():continue
        n+=1
        if n>opt.max_rows:a.error("Input exceeded max-rows")
        try:
            row=json.loads(line)
            frame=book.feed(row,snapshot=row.get("type")=="snapshot")
            protocol.observe(frame)
            accepted+=1
        except (ProtocolError,ValueError,TypeError,KeyError,AttributeError):
            rejected+=1
            # A corrupt/unrecognized packet could have contained an order-book
            # update; do not allow subsequent deltas to run on stale state.
            book.state="AWAITING_SNAPSHOT"
            # Only a genuine later snapshot may restore scientific authority.
    protocol.finalize()
    result={"research_only":True,"publication_eligible":False,
            "production_admission":"NOT_AUTHORIZED",
            "data_truth":"SYNTHETIC_ONLY" if opt.source_type=="synthetic" else "HISTORICAL_DATA_NOT_INDEPENDENTLY_VERIFIED",
            "source_label":opt.source,"input_sha256":h,
            "total_messages":n,"accepted_messages":accepted,"rejected_messages":rejected,
            "scientific_status":"PROTOCOL_REPLAY_ONLY_NO_EDGE_EVIDENCE",
            "protocol":protocol.summary(),
            "endpoint_events":[asdict(e) for e in protocol.events[:100]],
            "events_truncated_for_output":max(0,len(protocol.events)-100)}
    print(json.dumps(result,sort_keys=True,indent=2,ensure_ascii=False,allow_nan=False))

if __name__=="__main__":main()
