import json
import os
import unittest
from unittest.mock import Mock, patch
from veto_research import microstructure as m, microstructure_context as c

NOW=1800000000000
BOOK={"lastUpdateId":1,"bids":[["99","2"]],"asks":[["101","1"]]}


class Store:
    def __init__(self):
        self.data={}
        self.reads=[]
    def put(self, raw):
        key=m.digest(raw)
        self.data[key]=raw
        return key
    def get(self, key, *, max_bytes):
        self.reads.append(key)
        raw=self.data[key]
        if len(raw)>max_bytes:
            raise ValueError("oversized")
        return raw


def fixture(source="depth", symbol="BTCUSDT"):
    store=Store()
    data=BOOK if source=="depth" else {"symbol":symbol,"time":NOW-1000,"openInterest":"123"} if source=="open_interest" else [{"symbol":symbol,"fundingTime":NOW-1000,"fundingRate":"0.0001","markPrice":"100"}]
    raw=json.dumps(data).encode()
    store.put(raw)
    receipt=m.project(source,symbol,raw,NOW,NOW+100)
    return store,store.put(m.canonical(receipt)),receipt


class ContextTests(unittest.TestCase):
    def test_valid_recomputed_and_expiry(self):
        for source in m.SOURCES:
            store, key, receipt=fixture(source)
            r=c.read(store,key,source,"BTCUSDT",NOW+100)
            self.assertEqual(r["evidence_id"],receipt["evidence_id"])
            self.assertEqual(len(store.reads),2)
            if source == "depth":
                self.assertEqual(r["liquidity"]["evidence_id"], receipt["evidence_id"])
                self.assertEqual(len(r["liquidity"]["rows"]), 6)
                self.assertFalse(r["liquidity"]["grants_execution_authority"])
            else:
                self.assertNotIn("liquidity", r)
            self.assertIsNone(c.read(store,key,source,"BTCUSDT",r["valid_until_ms"]+1))
            self.assertEqual(len(store.reads),3)

    def test_rehashed_fact_and_scope_rejected(self):
        store,key,r=fixture()
        r["facts"]["spread_bps"]="0"
        r["evidence_id"]=m.digest(m.canonical({k:v for k,v in r.items() if k!="evidence_id"}))
        altered=store.put(m.canonical(r))
        with self.assertRaises(ValueError):
            c.read(store,altered,"depth","BTCUSDT",NOW+100)
        with self.assertRaises(ValueError):
            c.read(store,key,"depth","ETHUSDT",NOW+100)
        with self.assertRaises(ValueError):
            c.read(store,key,"depth","BTCUSDT",NOW-1)

    def test_disabled_no_storage_or_network(self):
        factory=Mock()
        with patch.dict(os.environ,{},clear=True):
            r=c.configured("BTCUSDT",NOW,store_factory=factory)
        factory.assert_not_called()
        self.assertEqual(r["facts"],{})
        self.assertFalse(r["used_for_hypothesis"])

    def test_partial_and_scope_specific_pin(self):
        store,key,r=fixture()
        with patch.dict(os.environ,{"VETO_SPOT_DEPTH_SOURCE_APPROVED":"true",
                "VETO_MICROSTRUCTURE_BTCUSDT_DEPTH_ARTIFACT_ID":key},clear=True):
            out=c.configured("BTCUSDT",NOW+100,store)
            other=c.configured("ETHUSDT",NOW+100,store)
        self.assertEqual(out["status"],"PARTIAL")
        self.assertEqual(set(out["facts"]),{"depth"})
        self.assertEqual(other["facts"],{})
        self.assertEqual(out["risk_firewall_status"],"NOT_EVALUATED")

    def test_failed_source_does_not_hide_other(self):
        store,key,r=fixture("funding")
        with patch.dict(os.environ,{"VETO_USDM_CONTEXT_SOURCE_APPROVED":"true",
                "VETO_MICROSTRUCTURE_BTCUSDT_OPEN_INTEREST_ARTIFACT_ID":"a"*64,
                "VETO_MICROSTRUCTURE_BTCUSDT_FUNDING_ARTIFACT_ID":key},clear=True):
            out=c.configured("BTCUSDT",NOW+100,store)
        self.assertEqual(out["missing"]["open_interest"],"UNAVAILABLE")
        self.assertEqual(set(out["facts"]),{"funding"})

    def test_derivatives_delta_requires_two_verified_distinct_receipts(self):
        from decimal import Decimal
        store,key,r=fixture("open_interest")
        t=NOW-120000
        raw=json.dumps({"symbol":"BTCUSDT","time":t,"openInterest":"100"}).encode()
        store.put(raw)
        prior=m.project("open_interest","BTCUSDT",raw,t,t+100)
        prior_key=store.put(m.canonical(prior))
        env={"VETO_USDM_CONTEXT_SOURCE_APPROVED":"true","VETO_MICROSTRUCTURE_BTCUSDT_OPEN_INTEREST_ARTIFACT_ID":key,
             "VETO_MICROSTRUCTURE_BTCUSDT_OPEN_INTEREST_PREVIOUS_ARTIFACT_ID":prior_key}
        with patch.dict(os.environ,env,clear=True):
            row=c.configured("BTCUSDT",NOW+100,store)["facts"]["open_interest"]
            self.assertEqual(Decimal(row["derivatives_delta"]["metrics"]["change_pct"]),23)
            self.assertEqual(row["derivatives_delta"]["previous_evidence_id"],prior["evidence_id"])
            for invalid in (key,"f"*64):
                with patch.dict(os.environ,{"VETO_MICROSTRUCTURE_BTCUSDT_OPEN_INTEREST_PREVIOUS_ARTIFACT_ID":invalid}):
                    row=c.configured("BTCUSDT",NOW+100,store)["facts"]["open_interest"]
                    self.assertNotIn("derivatives_delta",row)



if __name__=="__main__":
    unittest.main()
