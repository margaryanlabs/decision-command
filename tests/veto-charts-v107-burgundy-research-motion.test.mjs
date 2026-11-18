import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {buildV87DemoCandles} from "../src/domain/veto-charts-v87-demo-candles.ts";
import {v89ConfirmedDemoPivots} from "../src/domain/veto-charts-v89-hero-scene.ts";
import {v106VerifiedDemoZones} from "../src/domain/veto-charts-v106-preview-zones.ts";
import {buildV107ProofReadout} from "../src/domain/veto-charts-v107-proof-sequence.ts";

const read = p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const chart=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const css=read("src/components/charts/veto-charts-v107-research-motion.css");

test("V107 research readout uses only actually displayed normalized candles and confirmed pivots",()=>{
  for(const frame of ["1H","4H","1D"]){
    const candles=buildV87DemoCandles(frame);
    for(let visible=0;visible<=candles.length;visible++){
      const pivots=v89ConfirmedDemoPivots(candles,visible);
      const zones=v106VerifiedDemoZones(pivots,visible);
      const readout=buildV107ProofReadout(candles,visible,pivots,zones,999);
      assert.equal(readout.closedCount,visible);
      assert.equal(readout.totalCount,candles.length);
      assert.equal(readout.candleIndex,visible?visible-1:null);
      assert.deepEqual(readout.candle,visible?candles[visible-1]:null);
      if(readout.zone){
        assert.ok(readout.zone.confirmedAt<visible);
        assert.ok(readout.zone.fromIndex<visible);
        assert.equal(readout.confirmedOnCandle,readout.zone.confirmedAt+1);
        assert.equal(readout.stage,"STRUCTURE_VERIFIED");
      }else{
        assert.equal(readout.stage,"OBSERVING");
        assert.equal(readout.confirmedOnCandle,null);
      }
    }
  }
});

test("V107 pinned candle readout cannot reveal a candle outside the current replay window",()=>{
  const candles=buildV87DemoCandles("4H");
  const pivots=v89ConfirmedDemoPivots(candles,16);
  const zones=v106VerifiedDemoZones(pivots,16);
  const pinned=buildV107ProofReadout(candles,16,pivots,zones,3);
  assert.equal(pinned.candleIndex,3);
  assert.deepEqual(pinned.candle,candles[3]);
  for(const index of [-1,16,23,NaN,null]){
    const actual=buildV107ProofReadout(candles,16,pivots,zones,index);
    assert.equal(actual.candleIndex,15);
  }
  const bad=buildV107ProofReadout(candles,NaN,pivots,zones,0);
  assert.equal(bad.closedCount,0);
  assert.equal(bad.candle,null);
  assert.equal(bad.zone,null);
  const future={
    id:"high:38",kind:"RESISTANCE",price:95,fromIndex:38,confirmedAt:40,
    lower:93.35,upper:96.65,
  };
  const injected=buildV107ProofReadout(candles,16,pivots,[future],null);
  assert.equal(injected.zone,null);
});

test("V107 chart actually explains exact candles, confirmed zones and limits in three functional views",()=>{
  assert.match(chart,/buildV107ProofReadout\(candles,visibleCount,pivots,visibleZones,pointerIndex\)/);
  assert.match(chart,/data-v107-proof-stage=\{research.stage\}/);
  assert.match(chart,/data-v107-chart-research="live-readout"/);
  assert.match(chart,/researchTab,setResearchTab/);
  assert.match(chart,/onClick=\{\(\)=>setResearchTab\(tab\)\}/);
  assert.match(chart,/aria-pressed=\{researchTab===tab\}/);
  assert.match(chart,/researchTab==="OBSERVE"/);
  assert.match(chart,/researchTab==="EVIDENCE"/);
  assert.match(chart,/researchTab==="RULE"/);
  assert.match(chart,/research.zone.confirmedAt/);
  assert.match(chart,/data-v107-proof-at=\{research.zone.confirmedAt\}/);
  assert.match(chart,/research.confirmedOnCandle/);
  assert.match(chart,/Только учебные значения/);
  assert.match(chart,/не настоящие котировки/);
  assert.match(chart,/v109ReplayDelay\(visibleCount,chapters,playbackSpeed\)/);
  assert.match(chart,/IntersectionObserver/);
  assert.match(chart,/prefers-reduced-motion: reduce/);
  assert.match(chart,/setPageVisible\(document.visibilityState==="visible"\)/);
  assert.doesNotMatch(chart,/fetch\(|new WebSocket|Math.random\(/);
});

test("V107 replaced passive steps with a five-stage interactive methodology, not fake performance data",()=>{
  assert.match(landing,/activeMethod,setActiveMethod/);
  assert.match(landing,/walkthrough\.map\(\(item,i\)=>/);
  assert.match(landing,/aria-pressed=\{activeMethod===i\}/);
  assert.match(landing,/onClick=\{\(\)=>setActiveMethod\(i\)\}/);
  assert.match(landing,/aria-controls="vc107-method-detail"/);
  assert.match(landing,/id="vc107-method-detail"/);
  assert.match(landing,/data-v107-method=\{method.code\}/);
  assert.match(landing,/method.proof/);
  assert.match(landing,/method.limit/);
  assert.match(landing,/Hyperliquid/);
  assert.match(landing,/AutoCharts/);
  assert.deepEqual([...landing.matchAll(/code:"(OBSERVE|CHALLENGE|DECIDE|EXECUTE|MEASURE)"/g)].map(match=>match[1]),
    ["OBSERVE","CHALLENGE","DECIDE","EXECUTE","MEASURE"]);
  assert.match(landing,/<Link to="\/veto-charts" className="vc107-method-cta"/);
  assert.match(landing,/Trading Intelligence & Execution Platform/);
  assert.match(landing,/import "\.\/veto-charts-v107-research-motion.css";/);
  assert.doesNotMatch(landing,/guaranteed return|\$\d+[,.]\d+M|прибыль \d+%/i);
});

test("V107 motion reveals a real proof moment in dark burgundy with reduced-motion safety",()=>{
  assert.match(css,/--vc106-ruby:#743747/);
  assert.match(css,/--vc106-ruby-deep:#401d2b/);
  assert.match(css,/--vc106-rose:#bb9aa6/);
  assert.match(css,/vc107-proof-trace/);
  assert.match(css,/vc107-zone-enter/);
  assert.match(css,/vc107-evidence-enter/);
  assert.match(css,/\.vc107-research-panel/);
  assert.match(css,/\.vc107-research-tabs/);
  assert.match(css,/\.vc107-method-detail/);
  assert.match(css,/\.vc106-process-step\[aria-pressed="true"\]/);
  assert.match(css,/@media\(max-width:550px\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/animation:none!important/);
  assert.match(css,/touch-action:manipulation/);
  assert.doesNotMatch(css,/#ff553d|rgba\(255,85,61/i);
  assert.doesNotMatch(css,/\.vc73-auth\s*\{|\.v10-workspace\s*\{/);
});
