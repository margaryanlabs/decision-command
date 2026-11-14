import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const route=readFileSync("src/routes/api.charts-research.ts","utf8");
const source=readFileSync("src/lib/veto-charts-v172-research.server.ts","utf8");
const protocol=readFileSync("src/domain/veto-charts-v172-server-research.ts","utf8");

test("V172 is an owner-authenticated route in existing Charts SSR only",()=>{
 assert.match(route,/createFileRoute\("\/api\/charts-research"\)/);
 assert.match(route,/verifyVetoChartsUser\(request\)/);
 assert.match(route,/if\(!user\)return reply\(\{ok:false,code:"AUTH_REQUIRED"\},401\)/);
 assert.match(route,/readV172OwnerServerResearch\(user\.id,instrumentId\)/);
 assert.doesNotMatch(route,/\bGET\s*:/);
 assert.match(route,/"Cache-Control":"private, no-store, max-age=0"/);
 assert.match(route,/"Vary":"Authorization"/);
});
test("caller can supply only a tiny allowlisted instrument, never OHLCV or time",()=>{
 assert.match(route,/if\(size>160\)/);
 assert.match(route,/keys\.length===1&&keys\[0\]==="instrumentId"/);
 assert.match(route,/typeof obj\["instrumentId"\]==="string"&&allow\.has/);
 assert.doesNotMatch(route,/obj\["(?:dailyRows|fourHourRows|candles|asOf)"\]/);
});
test("server does not fetch until explicitly QA-enabled, uses market parser",()=>{
 assert.match(source,/import "@tanstack\/react-start\/server-only"/);
 assert.match(source,/VETO_CHARTS_V172_RESEARCH_READ_ENABLED/);
 assert.match(source,/!==("true"|'true')/);
 assert.match(source,/fetchCandles\(symbol,interval,limit,AbortSignal\.timeout\(12_000\)\)/);
 assert.match(source,/makeV169ResearchInput\(\{/);
 assert.match(source,/selectedCoin:symbol,verifiedMarket:marketFor\(instrumentId\)/);
 assert.match(source,/dailyFetchedAt:daily\.fetchedAt,fourHourFetchedAt:fourHour\.fetchedAt/);
 assert.match(source,/ownerNextAllowed=new Map/);
 assert.doesNotMatch(source,/(?:process\.env\["SUPABASE_SERVICE_ROLE_KEY"\]|paper_control|veto_chart_paper_fills|upsert|insert\()/);
});
test("projection gives no future Paper orders or authenticated trading edge",()=>{
 assert.match(protocol,/persistedToOwnerLedger:false/);
 assert.match(protocol,/registeredProspectively:false/);
 assert.match(protocol,/authorizesPaperOrder:false/);
 assert.match(protocol,/authorizesLiveOrder:false/);
 assert.match(protocol,/linkedPaperRunId:null/);
 assert.match(protocol,/attributablePaperPnlUsd:null/);
 assert.match(protocol,/SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED/);
});
