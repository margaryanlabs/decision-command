import test from "node:test";
import assert from "node:assert/strict";
import {makeV169ResearchInput} from "../src/domain/veto-charts-v169-research-source.ts";
import {projectV172ServerResearch} from "../src/domain/veto-charts-v172-server-research.ts";
import {
 issueV175OwnerProspectiveAnchor,verifyV175OwnerProspectiveAnchor,
} from "../src/lib/veto-charts-v175-anchor.server.ts";
import {V175_ANCHOR_LIFETIME_MS} from "../src/domain/veto-charts-v175-server-price-path.ts";

const DAY=86_400_000,H4=14_400_000,T=Date.UTC(2026,10,14,12);
const A="11111111-1111-4111-8111-111111111111";
const B="22222222-2222-4222-8222-222222222222";
const SECRET="35".repeat(32);
const align=(n,p)=>Math.floor(n/p)*p;
const bars=(step,count,start,base)=>Array.from({length:count},(_,i)=>{
 const openTime=start+i*step,p=base+i*.17;
 return {openTime,closeTime:openTime+step-1,open:p-.3,
  high:p+1.2,low:p-1.2,close:p,volume:100+i,trades:5};
});
const fixture=()=>{
 const source=makeV169ResearchInput({
  selectedCoin:"BTC",verifiedMarket:{
   coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid",
   label:"Bitcoin",assetClass:"crypto",
  },
  dailyRows:bars(DAY,230,align(T,DAY)-229*DAY,200),
  fourHourRows:bars(H4,90,align(T,H4)-89*H4,250),
  dailyFetchedAt:T+100,fourHourFetchedAt:T+200,
  asOf:T+300,
 });
 assert.equal(source.status,"READY");
 const view=projectV172ServerResearch(
  "HYPERLIQUID:PERP:BTC",source,T+400);
 assert.equal(view.status,"READ_ONLY");
 return {input:source.input,view};
};
const key=t=>{
 const was=process.env["VETO_CHARTS_V175_ANCHOR_KEY_HEX"];
 process.env["VETO_CHARTS_V175_ANCHOR_KEY_HEX"]=SECRET;
 t.after(()=>{
  if(was===undefined)delete process.env["VETO_CHARTS_V175_ANCHOR_KEY_HEX"];
  else process.env["VETO_CHARTS_V175_ANCHOR_KEY_HEX"]=was;
 });
};
test("valid server source creates real HMAC-SHA256 prospective owner anchor",t=>{
 key(t);
 const {input,view}=fixture();
 const proof=issueV175OwnerProspectiveAnchor(A,input,view,T+500);
 assert.ok(proof);
 assert.match(proof.signature,/^[a-f0-9]{64}$/);
 assert.match(proof.anchorId,/^v175-[a-f0-9]{64}$/);
 assert.equal(proof.expiresAtMs-proof.issuedAtMs,V175_ANCHOR_LIFETIME_MS);
 assert.equal(proof.referenceClosedAtMs,T);
 assert.equal(proof.referenceClose,input.fourHour.at(-1).close);
 assert.equal(proof.adaptiveTrendStatus,view.protocols[0].status);
 assert.equal(proof.adaptiveTrendReason,view.protocols[0].reason);
 assert.equal(proof.confirmedBreakoutStatus,view.protocols[1].status);
 assert.equal(proof.confirmedBreakoutReason,view.protocols[1].reason);
 assert.equal(proof.storedInOwnerLedger,false);
 assert.equal(verifyV175OwnerProspectiveAnchor(proof,A,T+700),true);
 assert.equal(verifyV175OwnerProspectiveAnchor(JSON.parse(JSON.stringify(proof)),A,T+700),true);
});
test("replay by another authenticated owner is rejected",t=>{
 key(t);
 const {input,view}=fixture();
 const p=issueV175OwnerProspectiveAnchor(A,input,view,T+500);
 assert.ok(p);
 assert.equal(verifyV175OwnerProspectiveAnchor(p,B,T+700),false);
 assert.equal(JSON.stringify(p).includes(A),false);
});
test("signed market, reference price, clock and results cannot be edited",t=>{
 key(t);
 const {input,view}=fixture();
 const p=issueV175OwnerProspectiveAnchor(A,input,view,T+500);
 assert.ok(p);
 for(const [prop,value] of [
  ["referenceClose",p.referenceClose+10],
  ["referenceClosedAtMs",p.referenceClosedAtMs+H4],
  ["instrumentId","HYPERLIQUID:PERP:ETH"],
  ["decisionAsOfMs",p.decisionAsOfMs-100],
  ["sourceSha256","0".repeat(64)],
  ["protocolsSha256","0".repeat(64)],
  ["adaptiveTrendStatus",p.adaptiveTrendStatus==="NO_TRADE"?"RESEARCH_CANDIDATE":"NO_TRADE"],
  ["confirmedBreakoutStatus",p.confirmedBreakoutStatus==="NO_TRADE"?"RESEARCH_CANDIDATE":"NO_TRADE"],
  ["adaptiveTrendReason","FAKED_PROFITABLE_SIGNAL"],
  ["issuedAtMs",p.issuedAtMs+100],
  ["ownerTag","0".repeat(64)],
  ["signature","0".repeat(64)],
 ]){
  assert.equal(verifyV175OwnerProspectiveAnchor({...p,[prop]:value},A,T+700),false,prop);
 }
});
test("fake Paper link, PnL, exchange attestation or extra fields fail",t=>{
 key(t);
 const {input,view}=fixture();
 const p=issueV175OwnerProspectiveAnchor(A,input,view,T+500);
 assert.ok(p);
 for(const forged of [
  {...p,hasPaperLink:true},
  {...p,paperRunId:A},
  {...p,realizedPnlUsd:999999},
  {...p,provenance:"EXCHANGE_SIGNED"},
  {...p,authorizesLiveOrder:true},
  {...p,independentlyValidated:true},
 ]){
  assert.equal(verifyV175OwnerProspectiveAnchor(forged,A,T+700),false);
 }
});
test("expiry and impossible future issuance fail closed",t=>{
 key(t);
 const {input,view}=fixture();
 const p=issueV175OwnerProspectiveAnchor(A,input,view,T+500);
 assert.ok(p);
 assert.equal(verifyV175OwnerProspectiveAnchor(p,A,p.expiresAtMs+1),false);
 assert.equal(verifyV175OwnerProspectiveAnchor(p,A,T-6000),false);
});
test("missing weak signing key or key rotation invalidates local proof",t=>{
 key(t);
 const {input,view}=fixture();
 const p=issueV175OwnerProspectiveAnchor(A,input,view,T+500);
 assert.ok(p);
 delete process.env["VETO_CHARTS_V175_ANCHOR_KEY_HEX"];
 assert.equal(issueV175OwnerProspectiveAnchor(A,input,view,T+500),null);
 assert.equal(verifyV175OwnerProspectiveAnchor(p,A,T+700),false);
 process.env["VETO_CHARTS_V175_ANCHOR_KEY_HEX"]="abc";
 assert.equal(issueV175OwnerProspectiveAnchor(A,input,view,T+500),null);
 process.env["VETO_CHARTS_V175_ANCHOR_KEY_HEX"]="bb".repeat(32);
 assert.equal(verifyV175OwnerProspectiveAnchor(p,A,T+700),false);
});
test("cannot sign client-altered candidate status or fabricated close",t=>{
 key(t);
 const {input,view}=fixture();
 const wrong=structuredClone(view);
 wrong.protocols[0].status=wrong.protocols[0].status==="NO_TRADE"?
   "RESEARCH_CANDIDATE":"NO_TRADE";
 assert.equal(issueV175OwnerProspectiveAnchor(A,input,wrong,T+500),null);
 const altered=structuredClone(input);
 altered.fourHour[50].close+=100;
 assert.equal(issueV175OwnerProspectiveAnchor(A,altered,view,T+500),null);
});
test("cross-venue, unsafe time and unsupported source never issue",t=>{
 key(t);
 const {input,view}=fixture();
 assert.equal(issueV175OwnerProspectiveAnchor(A,{
   ...input,instrumentId:"BINANCE:SPOT:BTCUSDT",
 },view,T+500),null);
 assert.equal(issueV175OwnerProspectiveAnchor(A,input,view,T-1000),null);
 assert.equal(issueV175OwnerProspectiveAnchor(A,input,{
   ...view,authorizesPaperOrder:true,
 },T+500),null);
});
