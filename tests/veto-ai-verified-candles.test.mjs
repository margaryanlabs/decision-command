import test from "node:test";
import assert from "node:assert/strict";
import {verifiedCandles} from "../src/domain/veto-ai-dialogue.ts";
const start=1800000000000,step=3600000,id="a".repeat(64);
function fixture(){const observed=start+24*step;return {answer:"fixture",mode:"RULE_BASED",evidence:[{tool:"market",payload:{state:"OBSERVED",evidence_id:id,observed_ms:observed,facts:{close:101,range_low_24h:99,range_high_24h:102},candles:{version:"verified-candles-v1",evidence_id:id,observed_ms:observed,bars:Array.from({length:24},(_,i)=>[start+i*step,100,102,99,101,10])}}}]};}
test("valid closed candles",()=>assert.equal(verifiedCandles(fixture())?.bars.length,24));
for(const fault of ["id","gap","close","range","volume","missing"])test("reject "+fault,()=>{const r=fixture(),p=r.evidence[0].payload,c=p.candles;
if(fault==="id")c.evidence_id="b".repeat(64);
if(fault==="gap")c.bars[1][0]+=step;
if(fault==="close")c.bars[23][4]=100;
if(fault==="range")c.bars[23][2]=105;
if(fault==="volume")c.bars[0][5]=-1;
if(fault==="missing")delete p.candles;
assert.equal(verifiedCandles(r),null);});
