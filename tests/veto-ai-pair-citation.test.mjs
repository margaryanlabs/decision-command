import test from "node:test";
import assert from "node:assert/strict";
import {decodeReply,evidenceCitationIds,answerCitationParts} from "../src/domain/veto-ai-dialogue.ts";
const end=1800000000000, cutoff=end+1000, a="a".repeat(64), b="b".repeat(64), raw="c".repeat(64);
function fixture(metric="correlation"){
 const relative=metric==="relative_performance";
 const window={hours:24,samples:24,start_ms:end-86400000,end_ms:end,left_return_pct:2,right_return_pct:1,relative_return_pp:1,...(relative?{}:{correlation:.5,direction_agreement:.75})};
 const comparison={peer:"ETHUSDT",peer_evidence_id:b,as_of_ms:cutoff,causal_attribution:false,version:relative?"native-relative-performance-v1":"native-correlation-v1",state:relative?"COMPARED":"COMPUTED",...(relative?{higher_return_instrument:"BTCUSDT"}:{}),calculation_evidence:{version:relative?"relative-return-calculation-v1":"cross-market-calculation-v1",window_return_method:"SIMPLE_CLOSE_TO_CLOSE_PERCENT",...(relative?{}:{correlation_method:"PEARSON_HOURLY_LOG_RETURNS"}),anchor_raw_sha256:raw,peer_raw_sha256:"d".repeat(64),anchor_available_ms:end,peer_available_ms:end+1,windows:[window]}};
 return {version:"contextual-agent-v1",decision:"WAIT",grants_execution_authority:false,quality_claim:"NOT_ESTABLISHED",mode:"RULE_BASED",answer:`Anchor [${a}] peer [${b}] raw [${raw}]`,evidence:[{tool:"challenge",payload:{state:"OBSERVED",context:{instrument:"BTCUSDT"},evidence_id:a,artifact_id:"e".repeat(64),observed_ms:end,available_ms:end,decision:"WAIT",risk_authority:false,[metric]:comparison}}]};
}
const ids=f=>evidenceCitationIds(decodeReply(f,"BTCUSDT"));
test("correlation links both admitted observations, not raw digest",()=>{
 const f=fixture(); assert.deepEqual(ids(f),[a,b]);
 const parts=answerCitationParts(decodeReply(f,"BTCUSDT"));
 assert.deepEqual(parts.filter(p=>p.source!==null).map(p=>p.source),[1,2]);
 assert.equal(parts.map(p=>p.text).join(""),f.answer);
});
test("relative performance links both receipts",()=>assert.deepEqual(ids(fixture("relative_performance")),[a,b]));
test("undefined correlation retains the observed source",()=>{
 const f=fixture(), c=f.evidence[0].payload.correlation;
 c.state="UNDEFINED_LOW_VARIANCE";c.calculation_evidence.windows[0].correlation=null;
 assert.deepEqual(ids(f),[a,b]);
});
test("malformed peer receipts do not become citation links",()=>{
 for(const mutate of [c=>c.peer="BTCUSDT",c=>c.peer="AAPL",c=>c.peer_evidence_id=a,c=>c.peer_evidence_id="bad",c=>c.causal_attribution=true,c=>c.as_of_ms=end-1,c=>c.calculation_evidence.peer_available_ms=cutoff+1,c=>c.calculation_evidence.anchor_available_ms=end+1,c=>c.calculation_evidence.windows[0].end_ms=end-3600000,c=>c.calculation_evidence.windows[0].samples=23,c=>c.calculation_evidence.windows[0].correlation=2,c=>c.calculation_evidence.peer_raw_sha256="bad",c=>c.version="unknown",c=>c.calculation_evidence.windows[0].relative_return_pp=99]){
  const f=fixture();mutate(f.evidence[0].payload.correlation);assert.deepEqual(ids(f),[a]);
 }
});
test("historical or dual projected comparisons are not promoted",()=>{
 const f=fixture(); f.evidence[0].payload.state="HISTORICAL_STALE";assert.deepEqual(ids(f),[a]);
 const dual=fixture();dual.evidence[0].payload.relative_performance=fixture("relative_performance").evidence[0].payload.relative_performance;assert.deepEqual(ids(dual),[a]);
});
