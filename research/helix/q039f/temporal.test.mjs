import {temporal} from './temporal.mjs';
const T=Date.UTC(2026,10,20,12),H=300000,base={"source":"REST_TAKER","symbol":"BTCUSDT","convention":"START","labelAt":1795176000000,"durationMs":300000,"revision":"fixture","value":1.2,"receivedAt":null};
const cases=[["same interval labels",()=>{const r=temporal([base,{...base,source:"CSV_TAKER",convention:"END",labelAt:T+H}],T+H);return r.rows[0].start===r.rows[1].start&&r.rows[0].end===r.rows[1].end}],
["not closed",()=>temporal([base],T+H-1).rows[0].reason==="INTERVAL_NOT_CLOSED"],
["historical receipt absent",()=>{const x=temporal([base],T+H);return x.rows[0].reason==="HISTORICAL_AVAILABILITY_ASSUMED"&&!x.forwardEvidenceEligible&&!x.executionAuthorized}],
["late receipt",()=>temporal([{...base,receivedAt:T+H+60001}],T+H+60000,60000).rows[0].reason==="LATE_RECEIPT"],
["exact boundary receipt",()=>temporal([{...base,receivedAt:T+H}],T+H).rows[0].observedReceiptStructurallyTimely],
["embargo from end",()=>temporal([{...base,receivedAt:T+H}],T+H+59999,60000).rows[0].reason==="EMBARGO"],
["claimed timestamp not verified",()=>!temporal([{...base,receivedAt:T+H}],T+H).rows[0].availabilityVerified],
["duplicate",()=>{try{temporal([base,{...base,revision:"2"}],T+H);return false}catch(e){return String(e).includes("DUPLICATE")}}],
["receipt before end",()=>{try{temporal([{...base,receivedAt:T+H-1}],T+H);return false}catch(e){return String(e).includes("RECEIPT")}}],
["unknown label",()=>{try{temporal([{...base,convention:"UNKNOWN"}],T+H);return false}catch(e){return String(e).includes("RECORD")}}],
["off grid",()=>{try{temporal([{...base,labelAt:T+1}],T+H);return false}catch(e){return String(e).includes("RECORD")}}],
["execution flag",()=>{try{temporal([{...base,executionAuthorized:true}],T+H);return false}catch(e){return String(e).includes("AUTHORITY")}}],
["missing receipt not silently assumed",()=>{try{const x={...base};delete x.receivedAt;temporal([x],T+H);return false}catch(e){return String(e).includes("RECEIPT")}}],
["invalid embargo",()=>{try{temporal([base],T+H,-1);return false}catch(e){return String(e).includes("CONFIG")}}]];
for(const [name,f] of cases){if(!f())throw Error(name);console.log('PASS '+name);}
