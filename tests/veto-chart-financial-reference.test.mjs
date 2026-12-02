import test from "node:test";
import assert from "node:assert/strict";
import {projectChartFinancialReference} from "../src/domain/veto-ai-chart-integration.ts";
const end=Date.parse("2026-12-01T12:00:00Z"),now=end+60000;
const request={version:"chart-intelligence-v1",request_id:"test-1",venue:"hyperliquid",market_type:"perp",instrument:"BTC",base:"BTC",quote:"USD",timeframe:"4h",anchor_close_ms:end,replay:false,intent:"REFERENCE"};
function reply(q=request){const {version,request_id,replay,...scope}=q;return {version,request_id,status:q.intent==="EXACT"?"EXACT_CONTEXT":"REFERENCE_ONLY",as_of_ms:now,decision:"WAIT",grants_execution_authority:false,can_create_watch:false,can_overlay:false,requested_scope:scope,evidence:{scope:{instrument:"BTCUSDT",venue:"binance_us",market_type:"spot",timeframe:"1h",quote:"USDT"},id:"a".repeat(64),artifact_id:"b".repeat(64),observed_ms:end,available_ms:end+1000},...(q.intent==="EXACT"?{market:{},hypothesis:{}}:{reference:{alignment:"ALIGNED",return_1h_pct:1,return_24h_pct:2}})};}
test("remote reference keeps venue and clock distinct from native chart",()=>{
 const r=projectChartFinancialReference(reply(),request,now);
 assert.equal(r.relation,"INDEPENDENT_REFERENCE");assert.equal(r.context.instrument.id,"spot:binance_us:BTCUSDT");
 assert.equal(r.context.observation.interval,"1h");assert.equal(r.context.dataState,"OBSERVED");
 assert.equal(r.availability,"AFTER_CHART_ANCHOR");assert.equal(r.historicalJoin,false);assert.equal(r.authorizesTrade,false);
 assert.equal(r.artifactId,"b".repeat(64));assert.equal(r.chartAnchorMs,end);
});
test("exact scope does not imply historical availability",()=>{
 const q={...request,venue:"binance_us",market_type:"spot",quote:"USDT",instrument:"BTCUSDT",timeframe:"1h",intent:"EXACT"};
 const r=projectChartFinancialReference(reply(q),q,now);assert.equal(r.relation,"EXACT_SCOPE");assert.equal(r.availability,"AFTER_CHART_ANCHOR");
 assert.equal(r.historicalJoin,false);
});
test("replay, mismatched receipt or request identity and future clocks rejected",()=>{
 const raw=reply();
 for(const [r,q] of [[raw,{...request,replay:true}],[{...raw,request_id:"other"},request],[{...raw,as_of_ms:now+1},request],[{...raw,evidence:{...raw.evidence,available_ms:now+1}},request],[{...raw,evidence:{...raw.evidence,scope:{...raw.evidence.scope,venue:"binance"}}},request],[{...raw,can_overlay:true},request],[{...raw,grants_execution_authority:true},request],[{...raw,evidence:{...raw.evidence,observed_ms:end+3600000}},request]])assert.equal(projectChartFinancialReference(r,q,now),null);
});
test("old receipt cannot be promoted and availability is explicit",()=>{
 const raw=reply(),q={...request,anchor_close_ms:end+2000};
 assert.equal(projectChartFinancialReference(reply(q),q,now).availability,"AT_OR_BEFORE_CHART_ANCHOR");
 assert.equal(projectChartFinancialReference({...raw,as_of_ms:end+7200000},request,end+7200000),null);
 assert.equal(projectChartFinancialReference({...raw,status:"EVIDENCE_UNAVAILABLE",evidence:null,reference:undefined},request,now),null);
});
