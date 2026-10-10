"""E1B offline Bybit full-depth reconstruction + competing-outcome lab.

RESEARCH ONLY. Requires genuine synchronized REST full-depth snapshot and
consecutive full-depth deltas; partial depth feeds are NOT supported.
Neither a prediction engine nor a model of causal replenishment.
"""
from __future__ import annotations
from dataclasses import dataclass
from math import isfinite
from statistics import median
from typing import Any

VERSION="frontier-e1b-cause-specific-v0.1"

class ProtocolError(ValueError):
    pass

@dataclass(frozen=True)
class Frame:
    ts_ms:int
    update_id:int
    sequence:int
    bids:tuple[tuple[float,float],...]
    asks:tuple[tuple[float,float],...]
    segment:int
    @property
    def mid(self)->float:
        return (self.bids[0][0]+self.asks[0][0])/2.

@dataclass(frozen=True)
class Event:
    side:str
    started_at_ms:int
    finished_at_ms:int
    anchor_mid:float
    baseline_depth:float
    start_depth:float
    endpoint:str
    source_segment:int
    recovery_ms:int|None
    adverse_move_bps:float|None

@dataclass(frozen=True)
class ResearchObservation:
    ts_ms:int
    segment:int
    status:str
    bid_prior_recovery_median_ms:float|None
    ask_prior_recovery_median_ms:float|None
    bid_completed_count:int
    ask_completed_count:int
    version:str=VERSION

@dataclass
class _Pending:
    side:str
    started_at_ms:int
    anchor_mid:float
    baseline_depth:float
    start_depth:float
    source_segment:int

class BookRebuilder:
    """Reject depth gaps and update-id resets; no snapshot is fabricated."""
    def __init__(self)->None:
        self.bids:dict[float,float]={}
        self.asks:dict[float,float]={}
        self.last_u:int|None=None
        self.last_seq:int|None=None
        self.last_ts:int|None=None
        self.segment=0
        self.state="AWAITING_SNAPSHOT"

    @staticmethod
    def _parse(rows:Any,*,delta:bool)->list[tuple[float,float]]:
        if not isinstance(rows,list):
            raise ProtocolError("Missing list of levels")
        out=[];seen=set()
        for row in rows:
            if not isinstance(row,list) or len(row)!=2:
                raise ProtocolError("Malformed price level")
            try:p,q=float(row[0]),float(row[1])
            except (ValueError,TypeError):
                raise ProtocolError("Non-numeric price level") from None
            if not isfinite(p) or not isfinite(q) or p<=0 or q<0 or (not delta and q==0):
                raise ProtocolError("Nonpositive or nonfinite price/quantity")
            if p in seen:raise ProtocolError("Duplicate price within one update")
            seen.add(p);out.append((p,q))
        return out

    def feed(self,message:dict[str,Any],*,snapshot:bool=False)->Frame:
        if not isinstance(message,dict) or not isinstance(message.get("data"),dict):
            raise ProtocolError("Missing Bybit message/data")
        d=message["data"]
        try:
            u,seq=int(d["u"]),int(d["seq"])
            ts=int(message["cts"] if "cts" in message else message["ts"])
        except (KeyError,TypeError,ValueError):
            raise ProtocolError("Missing or invalid u, seq, ts/cts") from None
        if any(isinstance(x,bool) for x in (d.get("u"),d.get("seq"),message.get("cts",message.get("ts")))) or min(u,seq,ts)<0:
            raise ProtocolError("Invalid sequence or timestamp")
        b=self._parse(d.get("b"),delta=not snapshot)
        a=self._parse(d.get("a"),delta=not snapshot)
        if snapshot:
            if message.get("type")!="snapshot" or not b or not a:
                raise ProtocolError("Only a real aligned full-depth snapshot can initialize")
            if self.last_ts is not None and ts<self.last_ts:
                raise ProtocolError("Snapshot timestamp regressed")
            nb,na=dict(b),dict(a)
        else:
            if message.get("type")!="delta" or self.state!="VALID" or self.last_u is None or self.last_seq is None:
                raise ProtocolError("Must establish full-depth snapshot before delta")
            if u==1:
                self.state="AWAITING_SNAPSHOT"
                raise ProtocolError("Bybit reset u=1; explicit reinitialization required")
            if u!=self.last_u+1:
                self.state="AWAITING_SNAPSHOT"
                raise ProtocolError("Full-depth update-id gap or duplicate; resync required")
            if seq<=self.last_seq or ts<self.last_ts:
                self.state="AWAITING_SNAPSHOT"
                raise ProtocolError("Sequence/time regression; resync required")
            nb,na=self.bids.copy(),self.asks.copy()
            for dest,changes in ((nb,b),(na,a)):
                for p,q in changes:
                    if q==0:dest.pop(p,None)
                    else:dest[p]=q
        if not nb or not na or max(nb)>=min(na):
            self.state="AWAITING_SNAPSHOT"
            raise ProtocolError("Empty or crossed book")
        if snapshot:self.segment+=1
        self.bids,self.asks=nb,na
        self.last_u,self.last_seq,self.last_ts=u,seq,ts
        self.state="VALID"
        return Frame(ts,u,seq,tuple(sorted(nb.items(),reverse=True)),tuple(sorted(na.items())),self.segment)

def anchored_depth(frame:Frame,side:str,anchor:float,band_bps:float)->float:
    """Displayed quote notional within fixed price band anchored at event start."""
    if anchor<=0 or not 0<band_bps<100:raise ProtocolError("Invalid anchor/band")
    lo,hi=anchor*(1-band_bps/10000),anchor*(1+band_bps/10000)
    if side=="bid":
        if frame.bids[-1][0]>=lo:raise ProtocolError("Truncated bid-side depth band")
        return sum(p*q for p,q in frame.bids if lo<=p<=anchor)
    if side=="ask":
        if frame.asks[-1][0]<=hi:raise ProtocolError("Truncated ask-side depth band")
        return sum(p*q for p,q in frame.asks if anchor<=p<=hi)
    raise ProtocolError("Unknown book side")

class ResearchProtocol:
    """Historical event classification, no prediction or trading authorizations."""
    def __init__(self,*,lookback:int=4,band_bps:float=10.,drop_fraction:float=.5,
                 recover_fraction:float=.8,adverse_bps:float=10.,horizon_ms:int=5000,
                 max_gap_ms:int=1800,min_completed:int=3)->None:
        if not (lookback>=3 and 0<band_bps<100 and 0<drop_fraction<recover_fraction<=1
                and 0<adverse_bps<10000 and horizon_ms>0 and max_gap_ms>0 and min_completed>=1):
            raise ProtocolError("Invalid E1B parameters")
        self.lookback,self.band_bps=lookback,band_bps
        self.drop_fraction,self.recover_fraction=drop_fraction,recover_fraction
        self.adverse_bps,self.horizon_ms,self.max_gap_ms=adverse_bps,horizon_ms,max_gap_ms
        self.min_completed=min_completed
        self.past:list[Frame]=[]
        self.pending:dict[str,_Pending]={}
        self.blocked:dict[str,_Pending]={}
        self.events:list[Event]=[]
        self.last_segment:int|None=None
        self.last_ts:int|None=None
        self.state="EMPTY"
        self.quarantines=0

    def _finish(self,p:_Pending,ts:int,outcome:str,change:float|None=None)->None:
        self.events.append(Event(p.side,p.started_at_ms,ts,p.anchor_mid,p.baseline_depth,p.start_depth,
                                outcome,p.source_segment,(ts-p.started_at_ms) if outcome=="RECOVERY" else None,change))

    def _quarantine(self)->None:
        for p in self.pending.values():
            self._finish(p,self.last_ts if self.last_ts is not None else p.started_at_ms,"RIGHT_CENSORED")
        self.pending.clear();self.blocked.clear();self.past.clear()
        self.quarantines+=1;self.state="NEEDS_HISTORY"

    def observe(self,frame:Frame)->ResearchObservation:
        if self.last_ts is not None and frame.ts_ms<=self.last_ts:
            raise ProtocolError("Duplicate/regressing observation clock")
        if self.last_segment is not None and (frame.segment!=self.last_segment
                                             or frame.ts_ms-self.last_ts>self.max_gap_ms):
            self._quarantine()
        self.last_segment=frame.segment;self.last_ts=frame.ts_ms
        self.state="COLLECTING"
        remove=[]
        for side,p in self.pending.items():
            if frame.ts_ms-p.started_at_ms>self.horizon_ms:
                self._finish(p,p.started_at_ms+self.horizon_ms,"RIGHT_CENSORED")
                self.blocked[side]=p;remove.append(side);continue
            try:d=anchored_depth(frame,side,p.anchor_mid,self.band_bps)
            except ProtocolError:
                self._finish(p,frame.ts_ms,"RIGHT_CENSORED")
                self.blocked[side]=p;remove.append(side);continue
            adverse=(((p.anchor_mid-frame.mid) if side=="bid" else (frame.mid-p.anchor_mid))/p.anchor_mid*10000)
            recovered=d>=self.recover_fraction*p.baseline_depth
            stressed=adverse>=self.adverse_bps
            if recovered and stressed:self._finish(p,frame.ts_ms,"AMBIGUOUS",adverse)
            elif recovered:self._finish(p,frame.ts_ms,"RECOVERY",adverse)
            elif stressed:
                self._finish(p,frame.ts_ms,"ADVERSE_MOVE",adverse)
                self.blocked[side]=p
            else:continue
            remove.append(side)
        for side in remove:self.pending.pop(side,None)
        if len(self.past)>=self.lookback:
            for side in ("bid","ask"):
                if side in self.pending:continue
                if side in self.blocked:
                    p=self.blocked[side]
                    try:depth=anchored_depth(frame,side,p.anchor_mid,self.band_bps)
                    except ProtocolError:continue
                    if depth<self.recover_fraction*p.baseline_depth:continue
                    self.blocked.pop(side,None)
                anchor=frame.mid
                try:
                    previous=[anchored_depth(f,side,anchor,self.band_bps) for f in self.past[-self.lookback:]]
                    current=anchored_depth(frame,side,anchor,self.band_bps)
                except ProtocolError:
                    self.state="INSUFFICIENT_DEPTH"
                    continue
                reference=median(previous)
                if reference>0 and current<self.drop_fraction*reference:
                    self.pending[side]=_Pending(side,frame.ts_ms,anchor,reference,current,frame.segment)
        self.past.append(frame);self.past=self.past[-self.lookback:]
        return self.past_only_features(frame.ts_ms)

    def past_only_features(self,as_of_ms:int)->ResearchObservation:
        if self.last_ts is None or as_of_ms!=self.last_ts:
            raise ProtocolError("Only exact observed cutoff supported")
        done=[x for x in self.events if x.endpoint=="RECOVERY" and x.source_segment==self.last_segment
              and x.finished_at_ms<=as_of_ms]
        bid=[x.recovery_ms for x in done if x.side=="bid" and x.recovery_ms is not None]
        ask=[x.recovery_ms for x in done if x.side=="ask" and x.recovery_ms is not None]
        status=("RESEARCH_FEATURE_READY" if min(len(bid),len(ask))>=self.min_completed
                else "INSUFFICIENT_RECOVERY_HISTORY")
        if self.state=="INSUFFICIENT_DEPTH":status="INSUFFICIENT_DEPTH"
        return ResearchObservation(as_of_ms,self.last_segment or 0,status,
            float(median(bid)) if len(bid)>=self.min_completed else None,
            float(median(ask)) if len(ask)>=self.min_completed else None,len(bid),len(ask))

    def finalize(self)->tuple[Event,...]:
        if self.last_ts is not None:
            for p in self.pending.values():self._finish(p,self.last_ts,"RIGHT_CENSORED")
            self.pending.clear()
        return tuple(self.events)

    def summary(self)->dict[str,Any]:
        names=("RECOVERY","ADVERSE_MOVE","AMBIGUOUS","RIGHT_CENSORED")
        outcomes={k:sum(e.endpoint==k for e in self.events) for k in names}
        return {"research_only":True,"scientific_claim":"NONE","model_version":VERSION,
            "recorded_events":len(self.events),"outcomes":outcomes,
            "quarantined_segments":self.quarantines,
            "note":"No forecast/hazard/edge result can be inferred from synthetic fixture tests."}
