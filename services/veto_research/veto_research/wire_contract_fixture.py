"""Synthetic server-to-client contract fixture; no network or persistent state."""
import json
import os
from unittest.mock import patch
from . import intelligence_benchmark as gate, microstructure_context, cross_market
from . import hypothesis_book, financial_reasoning, reasoning_context


def build():
    end, now = gate.END, gate.NOW
    store = gate.Store()
    _, _, depth = gate.raw_receipt(store, "depth", gate.raw_depth())
    _, _, oi = gate.raw_receipt(store, "open_interest", {"symbol":"BTCUSDT","time":end,"openInterest":"100"})
    _, _, oi_old = gate.raw_receipt(store, "open_interest", {"symbol":"BTCUSDT","time":end-120000,"openInterest":"80"},end-120000)
    _, _, funding = gate.raw_receipt(store,"funding",[{"symbol":"BTCUSDT","fundingTime":end,"fundingRate":"0.0001","markPrice":"100"}])
    _, _, funding_old = gate.raw_receipt(store,"funding",[{"symbol":"BTCUSDT","fundingTime":end-8*gate.STEP,"fundingRate":"-0.0002","markPrice":"100"}],end-8*gate.STEP)
    flags={"VETO_SPOT_DEPTH_SOURCE_APPROVED":"true","VETO_USDM_CONTEXT_SOURCE_APPROVED":"true",
           "VETO_MICROSTRUCTURE_BTCUSDT_DEPTH_ARTIFACT_ID":depth,
           "VETO_MICROSTRUCTURE_BTCUSDT_OPEN_INTEREST_ARTIFACT_ID":oi,
           "VETO_MICROSTRUCTURE_BTCUSDT_OPEN_INTEREST_PREVIOUS_ARTIFACT_ID":oi_old,
           "VETO_MICROSTRUCTURE_BTCUSDT_FUNDING_ARTIFACT_ID":funding,
           "VETO_MICROSTRUCTURE_BTCUSDT_FUNDING_PREVIOUS_ARTIFACT_ID":funding_old}
    with patch.dict(os.environ,flags,clear=True):
        micro=microstructure_context.configured("BTCUSDT",now,store)
    series={symbol:{"observed_ms":end,"available_ms":end+200,"evidence_id":eid*64,"closes":gate.series(sign)}
            for symbol,eid,sign in (("BTCUSDT","a",1),("ETHUSDT","b",-1),("SOLUSDT","c",1))}
    cross=cross_market.build("BTCUSDT",end,now,series)
    brief=gate.brief()
    brief.update(microstructure_context=micro,cross_market_context=cross)
    book=hypothesis_book.build(brief)
    reasoning=financial_reasoning.synthesize(brief,now)
    reasoning["supplemental_context"]=reasoning_context.inventory(brief,reasoning)
    return {"end":end,"now":now,"micro":micro,"cross":cross,"book":book,"reasoning":reasoning}


if __name__=="__main__":
    print(json.dumps(build(),allow_nan=False))
