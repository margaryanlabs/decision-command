import test from "node:test";
import assert from "node:assert/strict";
import { answerChartQuestion, classifyChartQuestion } from "../src/domain/veto-charts-assistant.ts";

const base=1_780_000_000_000;
const row=(i)=>({
  openTime:base+i*3_600_000,closeTime:base+(i+1)*3_600_000-1,
  open:100,high:104,low:96,close:101,volume:200,trades:5
});
const rows=Array.from({length:96},(_,i)=>row(i));
const result={
 status:"READY",rows,lastCloseTime:rows.at(-1).closeTime,latestPrice:101,
 direction:"UP",atr14:3.3,rsi14:58,lastChangePct:1.7,
 ema20:[],ema50:[],supports:[],resistances:[],fibonacci:[],
 confirmedHighs:[],confirmedLows:[],swing:null,
};
const anchor=(index,price)=>({index,price,time:rows[index].closeTime});
const line={
 id:"support:12:42",side:"support",anchors:[anchor(12,98),anchor(42,101)],
 slopePerBar:.1,touches:3,status:"BROKEN",brokenAtIndex:70,endIndex:70,endPrice:103.8,
};
const event={
 kind:"SHIFT_CANDIDATE_DOWN",index:71,time:rows[71].closeTime,
 close:93,brokenPivot:anchor(51,95),availableBars:72,
};
const structure={status:"READY",swings:[],latestSwingState:"HL / LH",trendlines:[line],events:[event]};

test("RU/EN queries distinguish line explanations from generic structure or risks",()=>{
 assert.equal(classifyChartQuestion("Почему эта трендовая линия?"),"trendline");
 assert.equal(classifyChartQuestion("Trendline invalidation"),"trendline");
 assert.equal(classifyChartQuestion("Где BOS?"),"break");
 assert.equal(classifyChartQuestion("Почему слом структуры?"),"break");
 assert.equal(classifyChartQuestion("Show CHOCH"),"break");
 assert.equal(classifyChartQuestion("Какие сценарии?"),"scenario");
});
test("trendline answer cites real anchor prices, dates and exact targeted line",()=>{
 const a=answerChartQuestion("Почему эта трендовая?",result,"BTC","4h",true,structure);
 assert.equal(a.action,"highlight_trendline");
 assert.equal(a.targetLineId,line.id);
 assert.equal(a.evidence.closedAt,result.lastCloseTime);
 assert.ok(a.lines.some(v=>v.includes("98")&&v.includes("12")));
 assert.ok(a.lines.some(v=>v.includes("101")&&v.includes("42")));
 assert.ok(a.lines.some(v=>v.includes("Нарушение подтверждено")));
 assert.ok(!a.lines.some(v=>/вероятность 8[0-9]%/.test(v)));
});
test("BOS/Shift explains last confirmed event with observed swing and closed date",()=>{
 const a=answerChartQuestion("Почему слом структуры?",result,"BTC","4h",true,structure);
 assert.equal(a.action,"show_structure");
 assert.ok(a.title.includes('SHIFT?'));
 assert.ok(a.lines.some(v=>v.includes("95")));
 assert.ok(a.lines.some(v=>v.includes("72")));
});
test("missing level events or candidate trendline refuse drawing imaginary evidence",()=>{
 const empty={...structure,trendlines:[],events:[]};
 for(const q of ["Почему эта трендовая?","Где BOS?"]){
  const a=answerChartQuestion(q,result,"BTC","4h",true,empty);
  assert.equal(a.action,null);
  assert.equal(a.targetLineId,undefined);
 }
});
test("stale source cannot generate line actions despite existing structure data",()=>{
 const a=answerChartQuestion("Why this trendline?",{...result,status:"STALE"},"ETH","1h",false,structure);
 assert.equal(a.action,null);
 assert.equal(a.evidence.status,"STALE");
});
test("scenario explanation includes actual structure evidence but no made-up confidence",()=>{
 const a=answerChartQuestion("Сценарии пробоя",result,"SOL","4h",true,structure);
 assert.equal(a.action,"show_scenarios");
 assert.ok(a.lines.some(v=>v.includes("SHIFT CANDIDATE DOWN")));
 assert.ok(a.lines.some(v=>v.includes("TP/SL")));
});
