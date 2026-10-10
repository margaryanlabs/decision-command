from __future__ import annotations

import json
import unittest
from decimal import Decimal
from datetime import datetime,timezone
from urllib.parse import urlparse,parse_qs

import httpx

from veto_intelligence.research_replication_022 import (
  START_EPOCH,END_EPOCH,SECONDS,
)
from veto_intelligence.research_h023_capture import (
  eligible_hour,parse_source_bar,fetch_closed_hour,
  _canonical_ts,_numeric,OKX_URL,COINBASE_URL,
)


class H023ProspectiveGuards(unittest.TestCase):
    def test_never_collects_any_pre_holdout_hour(self):
        self.assertIsNone(eligible_hour(START_EPOCH-1))
        self.assertIsNone(eligible_hour(START_EPOCH))
        self.assertIsNone(eligible_hour(START_EPOCH+SECONDS+59))
        self.assertEqual(eligible_hour(START_EPOCH+SECONDS+60),START_EPOCH)

    def test_current_completed_hour_only_and_no_late_backfills(self):
        current=START_EPOCH+14*SECONDS
        self.assertEqual(eligible_hour(current+61),current-SECONDS)
        self.assertEqual(eligible_hour(current+900),current-SECONDS)
        self.assertIsNone(eligible_hour(current+901))
        self.assertIsNone(eligible_hour(current+40*60))

    def test_final_holdout_hour_closes_after_calendar_end(self):
        self.assertEqual(eligible_hour(END_EPOCH+61),END_EPOCH-SECONDS)
        self.assertIsNone(eligible_hour(END_EPOCH+SECONDS+61))

    def test_hourly_raw_provider_fields_are_exact_not_interpolated(self):
        t=START_EPOCH
        okx={"code":"0","data":[
            [str(t*1000),"10","11","9","10.24","1.001","9.2","10.24","1"],
            [str((t+SECONDS)*1000),"10","11","9","99","1.1","9","10","1"],
        ]}
        price,volume,raw=parse_source_bar("OKX",okx,t)
        self.assertEqual(price,Decimal("10.24"))
        self.assertEqual(volume,Decimal("1.001"))
        self.assertEqual(raw["barOpenTs"],_canonical_ts(t))
        self.assertEqual(raw["confirm"],"1")
        cb={"candles":[{"start":str(t),"close":"10.28","volume":"2.4"}]}
        cprice,cvolume,craw=parse_source_bar("COINBASE",cb,t)
        self.assertEqual(cprice,Decimal("10.28"))
        self.assertEqual(cvolume,Decimal("2.4"))
        self.assertEqual(craw["venue"],"COINBASE")

    def test_unclosed_or_duplicated_or_nonfinite_raw_candle_is_rejected(self):
        t=START_EPOCH
        row=[str(t*1000),"10","12","9","10","1","1","1","0"]
        with self.assertRaisesRegex(ValueError,"H023_OKX_UNCLOSED"):
            parse_source_bar("OKX",{"code":"0","data":[row]},t)
        row[8]="1"
        with self.assertRaisesRegex(ValueError,"DUPLICATED"):
            parse_source_bar("OKX",{"code":"0","data":[row,row]},t)
        row[4]="NaN"
        with self.assertRaisesRegex(ValueError,"NONFINITE"):
            parse_source_bar("OKX",{"code":"0","data":[row]},t)
        row[4]="0"
        with self.assertRaisesRegex(ValueError,"H023_INVALID_CLOSING_PRICE"):
            parse_source_bar("OKX",{"code":"0","data":[row]},t)
        self.assertIsNone(eligible_hour(END_EPOCH+10000))
        with self.assertRaises(ValueError):
            parse_source_bar("KRAKEN",{"code":"0","data":[row]},t)


class H023HttpSourceTests(unittest.IsolatedAsyncioTestCase):
    async def test_two_live_http_clients_are_strictly_public_and_hourly(self):
        t=START_EPOCH+2*SECONDS
        calls=[]
        def handler(req:httpx.Request):
            query=parse_qs(urlparse(str(req.url)).query)
            calls.append((str(req.url),query))
            if req.url.host=="www.okx.com":
                assert req.url.path=="/api/v5/market/history-candles"
                assert query["instId"]==["BTC-USDT"]
                assert query["after"]==[str((t+SECONDS)*1000)]
                return httpx.Response(200,json={"code":"0","data":[
                    [str(t*1000),"80","82","79","81","3","3","3","1"],
                ]})
            assert req.url.host=="api.coinbase.com"
            assert query["start"]==[str(t)]
            assert query["end"]==[str(t+SECONDS)]
            assert query["granularity"]==["ONE_HOUR"]
            return httpx.Response(200,json={"candles":[
                {"start":str(t),"close":"80.9","volume":"2.5"},
            ]})
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            a=await fetch_closed_hour(client,"OKX",t)
            b=await fetch_closed_hour(client,"COINBASE",t)
        self.assertEqual(a[0],Decimal("81"))
        self.assertEqual(b[0],Decimal("80.9"))
        self.assertEqual(len(a[3]),64)
        self.assertEqual(len(b[3]),64)
        self.assertEqual(len(calls),2)

    async def test_provider_not_available_is_error_not_fake_data(self):
        t=START_EPOCH+SECONDS
        async def failed(req:httpx.Request):
            return httpx.Response(429,json={"error":"too many requests"})
        async with httpx.AsyncClient(transport=httpx.MockTransport(failed)) as c:
            with self.assertRaises(httpx.HTTPStatusError):
                await fetch_closed_hour(c,"COINBASE",t)

    async def test_network_result_missing_target_hour_does_not_invent_source(self):
        t=START_EPOCH+SECONDS
        async def unrelated(req:httpx.Request):
            return httpx.Response(200,json={"candles":[]})
        async with httpx.AsyncClient(transport=httpx.MockTransport(unrelated)) as c:
            with self.assertRaisesRegex(ValueError,"SOURCE_CANDLE_MISSING"):
                await fetch_closed_hour(c,"COINBASE",t)


if __name__=="__main__":
    unittest.main()
