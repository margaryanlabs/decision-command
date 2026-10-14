import test from "node:test";
import assert from "node:assert/strict";
import { buildVetoPublicReadout } from "../src/domain/veto-public-readout.ts";
const NOW=Date.parse("2026-10-14T15:00:00Z");
const time=(offset)=>new Date(NOW+offset).toISOString();
function fixture() {
 return {
  heartbeats:[{status:"HEALTHY",heartbeat_at:time(-2000)}],
  states:[{symbol:"BTC",event_ts:time(-2000),market_state:"WAIT",data_quality_score:90,data_quality_status:"GOOD"}],
  safety:[{symbol:"BTC",event_ts:time(-2000),verdict:"CAUTION",safety_score:64,
    reasons:["CROWDING_RISK"],reevaluate_when:["Next safety review"]}],
  admissions:[{symbol:"BTC",direction:"long",event_ts:time(-2000),expires_at:time(7000),
    action:"WAIT",confidence:0.5,evidence_coverage:85.7,score:60,model_version:"test-v1",
    hard_vetoes:[],review_reasons:["EDGE_COST_HURDLE"],net_edge_bps:-8.25,
    required_edge_bps:15.5,reevaluate_when:["Increase evidence coverage"]}],
 };
}
test("VETO explains current WAIT with actual model edge and review triggers",()=>{
 const packet=buildVetoPublicReadout("BTC",fixture(),NOW);
 assert.equal(packet?.sourceVerified,true);
 assert.equal(packet.marketSafety.reasonCodes[0],"CROWDING_RISK");
 assert.equal(packet.marketSafety.reevaluateWhen[0],"Next safety review");
 assert.equal(packet.marketState.qualityStatus,"GOOD");
 assert.equal(packet.publishedModelAdmissions[0].publishedAction,"WAIT");
 assert.equal(packet.publishedModelAdmissions[0].observedNetEdgeBps,-8.25);
 assert.equal(packet.publishedModelAdmissions[0].requiredEdgeBps,15.5);
 assert.equal(packet.publishedModelAdmissions[0].reevaluateWhen[0],"Increase evidence coverage");
 assert.equal(packet.authorizesTrade,false);
});
test("unverified evidence suppresses all model explanation fields",()=>{
 const input=fixture();
 input.safety[0].event_ts=time(-30000);
 const packet=buildVetoPublicReadout("BTC",input,NOW);
 assert.equal(packet?.sourceVerified,false);
 assert.deepEqual(packet.marketSafety.reasonCodes,[]);
 assert.deepEqual(packet.marketSafety.reevaluateWhen,[]);
 assert.deepEqual(packet.publishedModelAdmissions,[]);
});
test("malformed bps and suspicious notes are omitted, never fabricated",()=>{
 const input=fixture();
 input.admissions[0].net_edge_bps=Infinity;
 input.admissions[0].required_edge_bps=-20;
 input.admissions[0].reevaluate_when=["<script>bad</script>","malicious\nnewline","Refresh verification"];
 const packet=buildVetoPublicReadout("BTC",input,NOW);
 assert.equal(packet?.publishedModelAdmissions[0].observedNetEdgeBps,null);
 assert.equal(packet?.publishedModelAdmissions[0].requiredEdgeBps,null);
 assert.deepEqual(packet?.publishedModelAdmissions[0].reevaluateWhen,["Refresh verification"]);
});
