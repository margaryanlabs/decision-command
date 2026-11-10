import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseVetoChartsIntelligenceEvidence,isVetoPublicBridgeSymbol}
 from "../src/domain/veto-charts-v121-intelligence-evidence.ts";
import {buildVetoPublicReadout}
 from "../src/domain/veto-public-readout.ts";

const NOW=Date.parse("2026-11-10T19:15:00Z");
const at=(n=0)=>new Date(NOW+n).toISOString();
const source=(state="READY",safety="CAUTION")=>({
 heartbeats:[{status:"HEALTHY",heartbeat_at:at(-3000),secret:"NEVER_EXPOSE"}],
 states:[{symbol:"BTC",event_ts:at(-3000),market_state:state,
  data_quality_status:"GOOD",data_quality_score:93,secret:"NEVER_EXPOSE"}],
 safety:[{symbol:"BTC",event_ts:at(-2000),verdict:safety,safety_score:82,
  reasons:["RISK_LIMIT"],reevaluate_when:["Wait for fresh confirmation"]}],
 admissions:[{symbol:"BTC",direction:"long",event_ts:at(-1000),expires_at:at(5000),
  action:"ENTER_LONG",confidence:.99,evidence_coverage:90,score:92,
  model_version:"veto-fi-1",hard_vetoes:[],review_reasons:[],
  net_edge_bps:21,required_edge_bps:12,secret:"EXECUTION_SECRET"}],
});
const payload=(state="READY",safety="CAUTION")=>
 buildVetoPublicReadout("BTC",source(state,safety),NOW);

test("V121 safely projects existing public readout without admissions or secrets",()=>{
 const raw=payload();
 assert.ok(raw);
 const parsed=parseVetoChartsIntelligenceEvidence(raw,"BTC",NOW+1000);
 assert.equal(parsed.state,"OBSERVED_PUBLIC_MODEL");
 assert.equal(parsed.requestedSymbol,"BTC");
 assert.equal(parsed.marketState,"READY");
 assert.equal(parsed.marketSafety,"CAUTION");
 assert.equal(parsed.qualityScore,93);
 assert.equal(parsed.safetyScore,82);
 assert.equal(parsed.independentProof,false);
 assert.equal(parsed.authorizesTrade,false);
 assert.equal(parsed.verifiedLiveTradeDecisionAvailable,false);
 assert.equal(parsed.publicModelEvidenceOnly,true);
 assert.equal(Object.hasOwn(parsed,"publishedModelAdmissions"),false);
 assert.doesNotMatch(JSON.stringify(parsed),/ENTER_LONG|EXECUTION_SECRET|NEVER_EXPOSE|netEdgeBps|confidence/i);
});

test("V121 READINESS is an observed model label, never permission",()=>{
 const state=parseVetoChartsIntelligenceEvidence(payload("READY","CLEAN"),"BTC",NOW);
 const veto=parseVetoChartsIntelligenceEvidence(payload("VETO","VETO"),"BTC",NOW);
 assert.equal(state.state,"OBSERVED_PUBLIC_MODEL");
 assert.equal(veto.state,"OBSERVED_PUBLIC_MODEL");
 assert.equal(veto.marketState,"VETO");
 assert.equal(veto.marketSafety,"VETO");
 assert.equal(state.authorizesTrade,false);
 assert.equal(veto.authorizesTrade,false);
});

test("V121 refuses spoofed symbols and unsupported trading pairs",()=>{
 const raw=payload();
 assert.equal(parseVetoChartsIntelligenceEvidence({...raw,requestedSymbol:"ETH"},"BTC",NOW).reason,"RESPONSE_INVALID");
 assert.equal(parseVetoChartsIntelligenceEvidence(raw,"DOGE/USDC",NOW).reason,"UNSUPPORTED_SYMBOL");
 assert.equal(isVetoPublicBridgeSymbol("BTC"),true);
 assert.equal(isVetoPublicBridgeSymbol("../BTC"),false);
 assert.equal(isVetoPublicBridgeSymbol("btc"),false);
});

test("V121 refuses stale, future-dated and unverified model evidence",()=>{
 const p=payload();
 const cases=[
  {...p,checkedAt:at(-30000)},
  {...p,checkedAt:at(20000)},
  {...p,heartbeat:{...p.heartbeat,observedAt:at(-50000)}},
  {...p,marketState:{...p.marketState,asOf:at(-20000)}},
  {...p,marketSafety:{...p.marketSafety,asOf:at(-20000)}},
 ];
 for(const x of cases)assert.equal(
  parseVetoChartsIntelligenceEvidence(x,"BTC",NOW).state,"WITHHELD");
 const invalid=payload();
 invalid.sourceVerified=false;
 assert.equal(parseVetoChartsIntelligenceEvidence(invalid,"BTC",NOW).reason,"SOURCE_UNVERIFIED");
 assert.equal(parseVetoChartsIntelligenceEvidence(null,"BTC",NOW).reason,"RESPONSE_INVALID");
});

test("V121 refuses unauthorized/contradictory payloads and untrusted markup",()=>{
 const p=payload();
 const cases=[
  {...p,authorizesTrade:true},
  {...p,verifiedLiveTradeDecisionAvailable:true},
  {...p,liveExchangeQuoteVerified:true},
  {...p,marketSafety:{...p.marketSafety,safetyScore:120}},
  {...p,marketState:{...p.marketState,qualityScore:-1}},
  {...p,marketSafety:{...p.marketSafety,reasonCodes:["<script>"]}},
  {...p,marketSafety:{...p.marketSafety,reevaluateWhen:["<img src=x>"]}},
  {...p,publishedModelAdmissions:{}},
 ];
 for(const x of cases)assert.equal(
  parseVetoChartsIntelligenceEvidence(x,"BTC",NOW).state,"WITHHELD");
});

test("V121 integration is on-demand same-origin, replay-safe and never queries private DB",()=>{
 const ui=readFileSync(new URL("../src/components/charts/veto-charts-v121-evidence-bridge.tsx",import.meta.url),"utf8");
 const context=readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx",import.meta.url),"utf8");
 assert.match(ui,/fetch\("\/api\/veto-public-readout\?symbol="/);
 assert.match(ui,/encodeURIComponent\(symbol\)/);
 assert.match(ui,/method:"GET",cache:"no-store"/);
 assert.match(ui,/controller\.signal\.aborted\|\|requestId\.current!==id/);
 assert.match(ui,/!isVetoPublicBridgeSymbol\(symbol\)\|\|replaying/);
 assert.match(ui,/onClick=\{\(\)=>void check\(\)\}/);
 assert.match(ui,/data-v121-intelligence-bridge/);
 assert.match(ui,/setTimeout\(\(\)=>\{setReadout\(null\);setPhase\("IDLE"\);\},left\)/);
 assert.match(context,/space === "research"/);
 assert.match(context,/VetoChartsV121EvidenceBridge/);
 assert.doesNotMatch(ui,/SUPABASE_SERVICE_ROLE_KEY|Authorization:|createOrder|sendOrder|PRIVATE_KEY/);
});
