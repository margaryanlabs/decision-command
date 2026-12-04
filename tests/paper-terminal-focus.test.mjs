import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { calculateChartStudy } from "../src/domain/chart-studies.ts";

const chart=readFileSync(new URL("../src/components/agent/paper-candlestick-chart.tsx",import.meta.url),"utf8");
const layout=readFileSync(new URL("../src/components/agent/server-paper-lab.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/agent/paper-appearance.css",import.meta.url),"utf8");

test("chart pans only existing verified completed OHLCV bars",()=>{
  assert.match(chart,/fetchCandles\(symbol, interval, 181\)/);
  assert.match(chart,/const history = source\.symbol === symbol/);
  assert.match(chart,/const rows = useMemo\(\(\) => history\.slice\(first, lastExclusive\)/);
  assert.match(chart,/verifiedPaperCandles\(/);
  assert.match(chart,/const \[barCount, setBarCount\] = useState\(72\)/);
  assert.match(chart,/Math\.max\(24,v-20\)/);
  assert.match(chart,/Math\.min\(180,v\+20\)/);
  assert.match(chart,/HISTORICAL/);
});
test("full-window chart focus is reversible and accessible",()=>{
  assert.match(chart,/setFocus\(v=>!v\)/);
  assert.match(chart,/event\.key==="Escape"/);
  assert.match(chart,/document\.body\.style\.overflow="hidden"/);
  assert.match(css,/paper-chart-window--focus/);
  assert.match(css,/position: fixed/);
  assert.match(chart,/aria-label=\{ru\?"Рыночный свечной терминал"/);
});
test("Bollinger overlay derived exclusively from completed exchange close data",()=>{
  assert.match(chart,/calculateChartStudy\(history, SPAN\[interval\], \{ id: "bollinger", period: 20 \}\)/);
  assert.match(chart,/studyPath\(values, first, lastExclusive - 1/);
  assert.match(chart,/indicators\.includes\("BB20"\)/);
  assert.doesNotMatch(chart,/Math\.random\(/);
  const step=900000;
  const rows=Array.from({length:42},(_,i)=>{
    const openTime=(i<21?i:i+1)*step,close=100+i;
    return {openTime,closeTime:openTime+step-1,open:close,high:close,low:close,close,volume:1};
  });
  const [mid,hi,lo]=calculateChartStudy(rows,step,{id:"bollinger",period:20});
  assert.equal(mid[18],null);
  assert.equal(mid[19],109.5);
  assert.ok(Math.abs(hi[19]-(109.5+2*Math.sqrt(33.25)))<1e-10);
  assert.ok(Math.abs(lo[19]-(109.5-2*Math.sqrt(33.25)))<1e-10);
  for(let i=21;i<40;i++)assert.deepEqual([mid[i],hi[i],lo[i]],[null,null,null]);
  assert.equal(mid[40],130.5);
});
test("heavy research panels are mounted only in their selected workspace",()=>{
  for(const tab of ["overview","intelligence","arena","execution","history"])
    assert.match(layout,new RegExp('workspace==="'+tab+'"'));
  assert.match(layout,/role="tab" aria-selected=\{workspace===id\}/);
  assert.match(layout,/workspace==="intelligence" && <PaperAgentIntelligence/);
  assert.match(layout,/workspace==="arena" && <PaperStrategyArena/);
  assert.match(layout,/workspace==="execution" && <PaperExecutionReality/);
  assert.match(layout,/workspace==="history" && <>/);
  assert.match(layout,/PaperCandlestickChart symbol=\{symbol\}/);
  assert.match(layout,/onClick=\{\(\)=>void control\("START"\)\}/);
});
