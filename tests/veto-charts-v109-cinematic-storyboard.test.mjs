import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildV87DemoCandles } from "../src/domain/veto-charts-v87-demo-candles.ts";
import { v89ConfirmedDemoPivots } from "../src/domain/veto-charts-v89-hero-scene.ts";
import {
  buildV109Chapters, v109AtCount, v109ReplayDelay,
} from "../src/domain/veto-charts-v109-storyboard.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const chart=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const css=read("src/components/charts/veto-charts-v109-cinematic-research.css");

test("V109 cinematic keyframes are chronological and each proof arrives only after its candle",()=>{
  for(const frame of ["1H","4H","1D"]){
    const candles=buildV87DemoCandles(frame),chapters=buildV109Chapters(candles);
    assert.deepEqual(chapters.map(c=>c.id),["OBSERVE","VERIFY","TEST","REVIEW"]);
    assert.equal(chapters.at(-1).visibleCount,candles.length);
    assert.ok(chapters.every((c,i)=>c.visibleCount>=1 &&
      c.visibleCount<=candles.length &&
      (i===0||c.visibleCount>chapters[i-1].visibleCount)));
    for(const ch of chapters.filter(c=>c.pivot)){
      assert.ok(ch.pivot.confirmedAt<ch.visibleCount);
      assert.ok(ch.pivot.index+2<=ch.pivot.confirmedAt);
      assert.ok(ch.pivot.index<ch.visibleCount);
    }
    assert.equal(buildV109Chapters(candles).map(c=>c.visibleCount).join(","),
      chapters.map(c=>c.visibleCount).join(","));
  }
  assert.deepEqual(buildV109Chapters([]),[]);
  assert.deepEqual(buildV109Chapters(buildV87DemoCandles("4H").slice(0,4)),[]);
});

test("V109 never leaks future pivot values in a manually scrubbed chart",()=>{
  for(const frame of ["1H","4H","1D"]){
    const candles=buildV87DemoCandles(frame);
    for(let n=0;n<=candles.length;n++){
      const scene=v109AtCount(candles,n);
      assert.ok(scene);
      const known=v89ConfirmedDemoPivots(candles,n);
      assert.deepEqual(scene.currentPivot,known.at(-1)??null);
      assert.equal(scene.latestClose,n?candles[n-1].close:null);
      assert.equal(scene.gapToPivot,
        n&&known.length?candles[n-1].close-known.at(-1).value:null);
      if(scene.currentPivot){
        assert.ok(scene.currentPivot.confirmedAt<n);
        assert.ok(scene.currentPivot.index<n);
      }
      if(scene.next)assert.ok(scene.next.visibleCount>n);
    }
    assert.equal(v109AtCount(candles,NaN)?.latestClose,null);
    assert.equal(v109AtCount(candles,-1)?.currentPivot,null);
  }
});

test("V109 replay deliberately holds at meaningful chapters, with speed and fallback",()=>{
  const chapters=buildV109Chapters(buildV87DemoCandles("4H"));
  for(const chapter of chapters.slice(0,3)){
    assert.equal(v109ReplayDelay(chapter.visibleCount,chapters,1),900);
    assert.equal(v109ReplayDelay(chapter.visibleCount,chapters,2),450);
    assert.equal(v109ReplayDelay(chapter.visibleCount,chapters,.5),1800);
  }
  assert.equal(v109ReplayDelay(chapters.at(-1).visibleCount,chapters,1),160);
  assert.equal(v109ReplayDelay(3,chapters,1),160);
  assert.equal(v109ReplayDelay(3,chapters,NaN),160);
});

test("V109 chart renders source-bound focus cues, manual chapters and an inspectable real terminal link",()=>{
  assert.match(chart,/buildV109Chapters\(candles\)/);
  assert.match(chart,/v109AtCount\(candles,visibleCount\)/);
  assert.match(chart,/data-v109-scene=\{chapterId\}/);
  assert.match(chart,/v109ReplayDelay\(visibleCount,chapters,playbackSpeed\)/);
  assert.match(chart,/className="vc109-proof-highlight"/);
  assert.match(chart,/data-v109-confirmed-at=\{focusPivot.confirmedAt\}/);
  assert.match(chart,/showStructure&&focusPivot&&/);
  assert.match(chart,/className="vc109-chapter-nav" role="group"/);
  assert.match(chart,/aria-pressed=\{chapterId===chapter.id\}/);
  assert.match(chart,/onClick=\{\(\)=>jumpChapter\(chapter.id\)\}/);
  assert.match(chart,/setVisibleCount\(target.visibleCount\)/);
  assert.match(chart,/setPlaying\(false\)/);
  assert.match(chart,/className="vc109-scene-next"/);
  assert.match(chart,/<Link to="\/veto-charts" className="vc109-scene-next"/);
  assert.match(chart,/VERIFIED AFTER CANDLE #/);
  assert.match(chart,/className="vc109-deep-dive"/);
  assert.match(chart,/<summary>/);
  assert.match(chart,/data-v89-scrubber="true"/);
  assert.match(chart,/DEMO · NOT QUOTES/);
  assert.doesNotMatch(chart,/placeOrder\(|guaranteedProfit|new WebSocket/);
});

test("V109 reduces first-screen clutter and mobile duplicate scroll while preserving accessible details",()=>{
  assert.match(landing,/import "\.\/veto-charts-v109-cinematic-research.css"/);
  assert.match(landing,/Trading Intelligence & Execution Platform/);
  assert.match(landing,/<section id="workflow" className="vc106-process"/);
  assert.doesNotMatch(landing,/className="vc86-workflow"/);
  assert.match(landing,/<Link to="\/veto-charts"/);
  assert.match(css,/\.vc109-chapter-narration/);
  assert.match(css,/\.vc109-deep-dive>summary/);
  assert.match(css,/\.vc109-proof-pulse/);
  assert.match(css,/@keyframes vc109-source-confirmed/);
  assert.match(css,/@media\(max-width:550px\)/);
  assert.match(css,/\.vc86-workflow\{\s*display:none/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/animation:none!important/);
  assert.doesNotMatch(css,/\.vc73-auth\s*\{|^body\s*\{/m);
});
