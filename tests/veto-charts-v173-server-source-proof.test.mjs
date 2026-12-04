import test from "node:test";
import assert from "node:assert/strict";
import {makeV169ResearchInput} from "../src/domain/veto-charts-v169-research-source.ts";
import {projectV172ServerResearch} from "../src/domain/veto-charts-v172-server-research.ts";
import {
 issueV173ServerSourceProof,verifyV173ServerSourceProof,
 V173_PROOF_TTL_MS,V173_PROOF_KIND,
} from "../src/lib/veto-charts-v173-proof.server.ts";

const DAY=86_400_000,H4=14_400_000,NOW=Date.UTC(2026,10,14,12);
const OWNER="11111111-1111-4111-8111-111111111111";
const OTHER="22222222-2222-4222-8222-222222222222";
const KEY="46".repeat(32);
const align=(value,span)=>Math.floor(value/span)*span;
const candles=(span,n,start,base)=>Array.from({length:n},(_,i)=>{
 const t=start+i*span,p=base+i*.19;
 return {openTime:t,closeTime:t+span-1,open:p-.4,
  high:p+1.3,low:p-1.3,close:p,volume:500+i,trades:10};
});
function fixture(){
 const receipt=makeV169ResearchInput({
  selectedCoin:"BTC",
  verifiedMarket:{coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid",label:"Bitcoin",assetClass:"crypto"},
  dailyRows:candles(DAY,230,align(NOW,DAY)-229*DAY,190),
  fourHourRows:candles(H4,90,align(NOW,H4)-89*H4,245),
  dailyFetchedAt:NOW+100,fourHourFetchedAt:NOW+200,
  asOf:NOW+300,
 });
 assert.equal(receipt.status,"READY");
 const view=projectV172ServerResearch("HYPERLIQUID:PERP:BTC",receipt,NOW+400);
 assert.equal(view.status,"READ_ONLY");
 return {input:receipt.input,view};
}
const setKey=(t)=>{
 const before=process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"];
 process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"]=KEY;
 t.after(()=>{
  if(before===undefined)delete process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"];
  else process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"]=before;
 });
};

test("real Node HMAC-SHA256 produces a bounded owner-bound read-only stamp",t=>{
 setKey(t);
 const {input,view}=fixture();
 const proof=issueV173ServerSourceProof(OWNER,input,view,NOW+500);
 assert.ok(proof);
 assert.equal(proof.kind,V173_PROOF_KIND);
 assert.equal(proof.expiresAtMs-proof.issuedAtMs,V173_PROOF_TTL_MS);
 assert.match(proof.sourceSha256,/^[a-f0-9]{64}$/);
 assert.match(proof.registrySha256,/^[a-f0-9]{64}$/);
 assert.match(proof.readoutSha256,/^[a-f0-9]{64}$/);
 assert.match(proof.signature,/^[a-f0-9]{64}$/);
 assert.equal(proof.authorizesPaperOrder,false);
 assert.equal(proof.authorizesLiveOrder,false);
 assert.equal(proof.persistedToOwnerLedger,false);
 assert.equal(proof.linkedPaperRunId,null);
 assert.equal(proof.attributablePaperPnlUsd,null);
 assert.equal(verifyV173ServerSourceProof(proof,OWNER,input,view,NOW+600),true);
});
test("different owner can never claim a server stamp",t=>{
 setKey(t);
 const {input,view}=fixture();
 const p=issueV173ServerSourceProof(OWNER,input,view,NOW+500);
 assert.ok(p);
 assert.equal(verifyV173ServerSourceProof(p,OTHER,input,view,NOW+600),false);
 assert.equal(verifyV173ServerSourceProof(p,"not-a-uuid",input,view,NOW+600),false);
 assert.equal(JSON.stringify(p).includes(OWNER),false);
});
test("altered source candles and readout statuses invalidate the signature",t=>{
 setKey(t);
 const {input,view}=fixture();
 const p=issueV173ServerSourceProof(OWNER,input,view,NOW+500);
 assert.ok(p);
 const newInput=structuredClone(input);
 newInput.fourHour[40].volume+=1;
 assert.equal(verifyV173ServerSourceProof(p,OWNER,newInput,view,NOW+600),false);
 const differentView=structuredClone(view);
 differentView.protocols[0].status=differentView.protocols[0].status==="NO_TRADE"
  ?"RESEARCH_CANDIDATE":"NO_TRADE";
 assert.equal(verifyV173ServerSourceProof(p,OWNER,input,differentView,NOW+600),false);
});
test("tampering digest, signature or authority fields is refused",t=>{
 setKey(t);
 const {input,view}=fixture();
 const p=issueV173ServerSourceProof(OWNER,input,view,NOW+500);
 assert.ok(p);
 for(const [key,value] of [
  ["signature","0".repeat(64)],["sourceSha256","0".repeat(64)],
  ["authorizesLiveOrder",true],["attributablePaperPnlUsd",9999],
  ["linkedPaperRunId",OWNER],["provenance","EXCHANGE_ATTESTED"],
 ]){
  const edited=JSON.parse(JSON.stringify(p));
  edited[key]=value;
  assert.equal(verifyV173ServerSourceProof(edited,OWNER,input,view,NOW+600),false,key);
 }
});
test("extra misleading claimed Paper fields are not permitted",t=>{
 setKey(t);
 const {input,view}=fixture();
 const proof=issueV173ServerSourceProof(OWNER,input,view,NOW+500);
 assert.ok(proof);
 assert.equal(verifyV173ServerSourceProof({...proof,outcomeId:OTHER},OWNER,input,view,NOW+600),false);
});
test("expired, future and inconsistent issue clocks cannot authenticate",t=>{
 setKey(t);
 const {input,view}=fixture();
 const proof=issueV173ServerSourceProof(OWNER,input,view,NOW+500);
 assert.ok(proof);
 assert.equal(verifyV173ServerSourceProof(proof,OWNER,input,view,proof.expiresAtMs+1),false);
 assert.equal(verifyV173ServerSourceProof(proof,OWNER,input,view,NOW-10_000),false);
 assert.equal(verifyV173ServerSourceProof({...proof,expiresAtMs:proof.expiresAtMs+1},OWNER,input,view,NOW+600),false);
});
test("unsigned / disabled secret or weak key never downgrades proof",t=>{
 const original=process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"];
 t.after(()=>{
  if(original===undefined)delete process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"];
  else process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"]=original;
 });
 const {input,view}=fixture();
 delete process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"];
 assert.equal(issueV173ServerSourceProof(OWNER,input,view,NOW+500),null);
 process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"]="short";
 assert.equal(issueV173ServerSourceProof(OWNER,input,view,NOW+500),null);
});
test("server rotation invalidates signatures from earlier key",t=>{
 setKey(t);
 const {input,view}=fixture();
 const proof=issueV173ServerSourceProof(OWNER,input,view,NOW+500);
 assert.ok(proof);
 process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"]="a7".repeat(32);
 assert.equal(verifyV173ServerSourceProof(proof,OWNER,input,view,NOW+600),false);
});
test("WITHHELD source never becomes server-signed regardless of secret",t=>{
 setKey(t);
 const {input,view}=fixture();
 assert.equal(issueV173ServerSourceProof(OWNER,input,{...view,status:"WITHHELD"},NOW+500),null);
 assert.equal(issueV173ServerSourceProof(OWNER,input,{...view,linkedPaperRunId:OWNER},NOW+500),null);
 assert.equal(issueV173ServerSourceProof(OWNER,input,{...view,authorizesPaperOrder:true},NOW+500),null);
});

test("server signer independently rejects a fabricated strategy outcome",t=>{
 setKey(t);
 const {input,view}=fixture();
 const fake=structuredClone(view);
 fake.protocols[0].status=fake.protocols[0].status==="NO_TRADE"?
  "RESEARCH_CANDIDATE":"NO_TRADE";
 assert.equal(issueV173ServerSourceProof(OWNER,input,fake,NOW+500),null);
});
test("server signer refuses forged source coverage and mismatched observation time",t=>{
 setKey(t);
 const {input,view}=fixture();
 const forged=structuredClone(view);
 forged.observations.dailyClosedBars+=1;
 assert.equal(issueV173ServerSourceProof(OWNER,input,forged,NOW+500),null);
 const wrongAt=structuredClone(input);
 wrongAt.source.observedAt-=100;
 assert.equal(issueV173ServerSourceProof(OWNER,wrongAt,view,NOW+500),null);
});
