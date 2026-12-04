import test from "node:test";
import {stripTypeScriptTypes} from "node:module";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const src=(p)=>readFileSync(resolve(root,p),"utf8");
const panel=src("src/components/charts/veto-charts-context-panel.tsx");
const css=src("src/components/charts/veto-charts-final-evidence-default.css");
const charts=src("src/components/charts/veto-charts-experience.tsx");

test("Evidence opens without selecting a line and shows observed chart context",()=>{
 assert.match(panel,/tab === "evidence" &&\s*\(selected \? \(/);
 assert.match(panel,/data-veto-evidence-default/);
 assert.match(panel,/context\.symbol/);
 assert.match(panel,/context\.interval\.toUpperCase\(\)/);
 assert.match(panel,/context\.result\.lastCloseTime/);
 assert.match(panel,/context\.result\.status/);
 assert.match(panel,/context\.result\.rows\.length/);
 assert.doesNotMatch(panel,/Выберите линию или зону/);
 assert.match(panel,/import "\.\/veto-charts-final-evidence-default\.css";/);
});

test("Evidence cannot claim a verified prediction when source is absent or replaying",()=>{
 assert.match(panel,/data-source-ready=\{ready \? "true" : "false"\}/);
 assert.match(panel,/ready && typeof context\.result\.lastCloseTime === "number"/);
 assert.match(panel,/Number\.isFinite\(context\.result\.lastCloseTime\)/);
 assert.match(panel,/replaying/);
 assert.match(panel,/не доказывает торгового преимущества/);
 assert.match(panel,/Воспроизведение не является ранее записанным прогнозом/);
 assert.match(panel,/Missing evidence is never invented/);
 assert.doesNotMatch(css,/background:\s*#[0-9a-fA-F]{3,8}\s*;\s*position:fixed/);
});

test("Object drill-down remains actionable, as-of-filtered, and mobile accessible",()=>{
 assert.match(panel,/object\.confirmedAt<=context\.asOf/);
 assert.match(panel,/object\.state!=="CANDIDATE"/);
 assert.match(panel,/object\.state!=="BROKEN"/);
 assert.match(panel,/onClick=\{\(\)=>onSelect\(object\.id\)\}/);
 assert.match(panel,/data-evidence-passport=\{selected\.id\}/);
 assert.match(charts,/onSelect=\{inspect\}/);
 assert.match(css,/min-height:45px/);
 assert.match(css,/@media\(max-width:440px\)/);
 assert.doesNotMatch(css,/\.v10-chart\s*\{/);
});


const reviewModule=stripTypeScriptTypes(src("src/domain/veto-charts-object-review.ts"),{mode:"strip"});
const {evaluateVetoChartObjectReview,chartObjectReviewStatusLabel}=await import("data:text/javascript,"+encodeURIComponent(reviewModule));
const baseReview={
 interval:"5m",objectAsOf:1_800_000_001,sliceAsOf:1_800_000_001,
 confirmedAt:1_799_700_000,lastCloseTime:1_800_000_000,
 sourceStatus:"READY",replaying:false,nowMs:1_800_100_000,
};

test("Selected object Evidence gives a time-bounded source receipt without a live prediction",()=>{
 assert.match(panel,/evaluateVetoChartObjectReview/);
 assert.match(panel,/objectAsOf: object\.asOf/);
 assert.match(panel,/const objectReview = selected \? reviewForObject\(selected\) : null/);
 assert.match(panel,/sliceAsOf: context\.asOf/);
 assert.match(panel,/lastCloseTime: context\.result\.lastCloseTime/);
 assert.match(panel,/replaying: context\.replaying/);
 assert.match(panel,/data-veto-object-review/);
 assert.match(panel,/data-veto-review-state=\{objectReview\.state\}/);
 assert.match(panel,/objectReview\.lastClosedAtMs/);
 assert.match(panel,/objectReview\.nextExpectedCloseAtMs/);
 assert.match(panel,/Next-bar time is an estimate, not a recorded observation/);
 assert.match(panel,/document\.addEventListener\("visibilitychange", tick\)/);
 assert.match(panel,/document\.removeEventListener\("visibilitychange", tick\)/);
 assert.match(panel,/<strong role="status" aria-live="polite">/);
 assert.match(panel,/Future bars and outcomes are not used/);
 assert.match(css,/\.veto-final-evidence-review\{/);
 assert.match(css,/border-left:3px solid #681A2B/);
 assert.match(css,/@media\(max-width:440px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
test("Review window stays bound to a real closed-bar prefix, not a fabricated stream",()=>{
 const item=evaluateVetoChartObjectReview(baseReview);
 assert.equal(item.state,"BOUND_TO_SLICE");
 assert.equal(item.lastClosedAtMs,1_800_000_000);
 assert.equal(item.nextExpectedCloseAtMs,1_800_300_000);
 assert.equal(item.mustRecomputeOnNextBar,true);
 const due=evaluateVetoChartObjectReview({...baseReview,nowMs:1_800_300_000});
 assert.equal(due.state,"REVIEW_DUE");
 assert.equal(due.nextExpectedCloseAtMs,1_800_300_000);
});
test("All five supported candle intervals schedule checks but never assert observations",()=>{
 for(const [interval,step] of [
  ["5m",300_000],["15m",900_000],["1h",3_600_000],
  ["4h",14_400_000],["1d",86_400_000],
 ]){
  const output=evaluateVetoChartObjectReview({...baseReview,interval});
  assert.equal(output.nextExpectedCloseAtMs,baseReview.lastCloseTime+step,interval);
  assert.equal(output.state,"BOUND_TO_SLICE",interval);
 }
});
test("Replay, bad provider state, wrong slice and clock uncertainty cannot claim current object",()=>{
 const replay=evaluateVetoChartObjectReview({...baseReview,replaying:true,nowMs:1_900_000_000});
 assert.equal(replay.state,"REPLAY_ONLY");
 assert.equal(replay.nextExpectedCloseAtMs,null,"No future bar in Time Machine");
 for(const sourceStatus of ["INSUFFICIENT","ERROR","STALE","LOADING"]){
  const state=evaluateVetoChartObjectReview({...baseReview,sourceStatus});
  assert.equal(state.state,"SOURCE_UNVERIFIED",sourceStatus);
  assert.equal(state.nextExpectedCloseAtMs,null);
 }
 for(const changed of [
  {objectAsOf:1_700_000_000},{confirmedAt:1_900_000_000},
  {lastCloseTime:1_900_000_000},{sliceAsOf:1_700_000_000},
  {lastCloseTime:null},
 ]){
  const item=evaluateVetoChartObjectReview({...baseReview,...changed});
  assert.equal(item.state,"CONTEXT_MISMATCH",JSON.stringify(changed));
  assert.equal(item.nextExpectedCloseAtMs,null);
 }
 for(const nowMs of [0,NaN,-1,1_700_000_000]){
  const item=evaluateVetoChartObjectReview({...baseReview,nowMs});
  assert.equal(item.state,"CLOCK_UNVERIFIED",String(nowMs));
  assert.equal(item.nextExpectedCloseAtMs,null);
 }
 const unknown=evaluateVetoChartObjectReview({...baseReview,interval:"17m"});
 assert.equal(unknown.state,"CLOCK_UNVERIFIED");
});


test("Evidence dialog traps Tab even without focusable children, and nested Escape takes priority",()=>{
 // Embedded recovery layout is non-modal; only the standalone sheet or fullscreen owns focus.
 assert.match(panel,/role=\{\(\(mobile&&!recoveryLayout\) \|\| fullscreen\) && open \? "dialog" : undefined\}/);
 assert.match(panel,/aria-modal=\{\(\(mobile&&!recoveryLayout\) \|\| fullscreen\) && open \? true : undefined\}/);
 assert.match(panel,/if \(!open \|\| \(!mobile && !fullscreen\) \|\| \(recoveryLayout && !fullscreen\)\) return;/);
 assert.match(panel,/\}, \[open, mobile, fullscreen,recoveryLayout\]\);/);
 assert.match(panel,/tabIndex=\{-1\}/);
 assert.match(panel,/if \(event\.key === "Escape" && !event\.defaultPrevented\)/);
 assert.match(panel,/if \(!first \|\| !last\) \{\s*event\.preventDefault\(\)/);
 assert.match(panel,/panelRef\.current\?\.focus\(\{preventScroll:true\}\)/);
 assert.match(panel,/!panelRef\.current\?\.contains\(document\.activeElement\)/);
 assert.match(panel,/\(event\.shiftKey \? last : first\)\.focus\(\{preventScroll:true\}\)/);
 assert.match(panel,/last\.focus\(\{preventScroll:true\}\)/);
 assert.match(panel,/first\.focus\(\{preventScroll:true\}\)/);
 assert.match(panel,/if\(previous\?\.isConnected\)previous\.focus\(\{preventScroll:true\}\)/);
 assert.match(panel,/document\.addEventListener\("keydown", escape\)/);
 assert.match(panel,/document\.removeEventListener\("keydown", escape\)/);
});

test("Unverified chart objects never advertise raw ACTIVE in any inspector headline",()=>{
 assert.match(panel,/chartObjectReviewStatusLabel\(object\.state, reviewForObject\(object\)\.state, ru\)/);
 assert.match(panel,/data-chart-object-status=\{reviewForObject\(object\)\.state\}/);
 assert.match(panel,/\{displayObjectState\(object\)\}/);
 assert.match(panel,/Last closed bar/);
 assert.match(panel,/data-chart-object-status=\{objectReview\?\.state \?\? "UNVERIFIED"\}/);
 assert.match(panel,/<b data-chart-object-status=\{objectReview\?\.state \?\? "UNVERIFIED"\}>\{displayObjectState\(selected\)\}/);
 assert.match(panel,/<small data-chart-object-status=\{objectReview\?\.state \?\? "UNVERIFIED"\}>\{displayObjectState\(selected\)\}/);
 assert.doesNotMatch(panel,/<small>\{selected\.state\}<\/small>/);
 assert.doesNotMatch(panel,/<b>\{selected\.state\}<\/b>/);
 assert.match(panel,/if \(!open \|\| space !== "charts" \|\| context\.replaying\) return/);
 assert.match(panel,/window\.setInterval\(tick, 30_000\)/);
});
test("Object ACTIVE is always bounded by recorded close and re-review, not its original pivot date",()=>{
 const latest=evaluateVetoChartObjectReview(baseReview);
 const due=evaluateVetoChartObjectReview({...baseReview,nowMs:1_800_300_000});
 const replay=evaluateVetoChartObjectReview({...baseReview,replaying:true});
 const degraded=evaluateVetoChartObjectReview({...baseReview,sourceStatus:"STALE"});
 assert.equal(chartObjectReviewStatusLabel("ACTIVE",latest.state,false),"Active in slice");
 assert.equal(chartObjectReviewStatusLabel("ACTIVE",latest.state,true),"Действует в срезе");
 assert.equal(chartObjectReviewStatusLabel("ACTIVE",due.state,false),"Recheck required");
 assert.equal(chartObjectReviewStatusLabel("ACTIVE",due.state,true),"Нужна повторная проверка");
 assert.equal(chartObjectReviewStatusLabel("ACTIVE",replay.state,false),"Historical slice");
 assert.equal(chartObjectReviewStatusLabel("ACTIVE",degraded.state,false),"Unverified");
 assert.equal(chartObjectReviewStatusLabel("ACTIVE","CLOCK_UNVERIFIED",true),"Не подтверждено");
 assert.equal(chartObjectReviewStatusLabel("CONFIRMED",latest.state,false),"Confirmed by close");
 assert.equal(chartObjectReviewStatusLabel("CANDIDATE",latest.state,true),"Кандидат");
 assert.equal(chartObjectReviewStatusLabel("BROKEN",due.state,false),"Broken · slice not refreshed");
 assert.notEqual(chartObjectReviewStatusLabel("ACTIVE",due.state,true),"ACTIVE");
});
