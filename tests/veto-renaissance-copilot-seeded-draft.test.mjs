import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

// Execute the actual seed-retirement effect with controlled composer state.
// Does not simulate React scheduling, browser keyboard, or model requests.
const source=readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx",import.meta.url),"utf8");
const start=source.indexOf("  useLayoutEffect(() => {\n    // A seeded historical question");
const end=source.indexOf("  useLayoutEffect(() => {\n    const content = panelRef",start);
assert.ok(start>=0&&end>start);
const code=source.slice(start,end);
const seed={nonce:1,question:"Describe this snapshot",sliceKey:"slice-a"};
function fixture(){
 let input="";
 const context={historicalAskSeed:seed,context:{replaying:true},activeSliceKey:"slice-a",copilotOwnerKey:"owner-a",historicalSeedApplied:{current:null},composerOwnerRef:{current:"owner-a"},ignoredHistoricalSeedRef:{current:null},isHistoricalAskSeedCurrent:(s,replaying,key)=>!!s&&replaying&&s.sliceKey===key,useLayoutEffect:fn=>fn(),setInput:v=>{input=typeof v==="function"?v(input):v;}};
 const run=()=>runInNewContext(code,context);
 run();
 return {context,run,get input(){return input;},edit:v=>{input=v;}};
}
test("retiring an untouched historical suggestion clears it",()=>{
 const f=fixture();assert.equal(f.input,seed.question);f.context.historicalAskSeed=null;f.run();assert.equal(f.input,"");
});
test("retiring the seed on the same historical slice preserves a manually edited draft",()=>{
 const f=fixture();f.edit("My own follow-up");f.context.historicalAskSeed=null;f.run();assert.equal(f.input,"My own follow-up");
});
test("edited historical draft cannot survive a changed slice or live transition while seeded",()=>{
 for(const patch of [{activeSliceKey:"slice-b"},{context:{replaying:false}}]){const f=fixture();f.edit("Historical question");Object.assign(f.context,patch);f.run();assert.equal(f.input,"");}
});
test("owner change clears the draft and does not reapply the same old seed",()=>{
 const f=fixture();f.edit("Private draft");f.context.copilotOwnerKey="owner-b";f.run();assert.equal(f.input,"");f.run();assert.equal(f.input,"");
 f.context.historicalAskSeed={...seed,nonce:2};f.run();assert.equal(f.input,seed.question);
});
test("a new explicit seed replaces the previous suggestion",()=>{
 const f=fixture();f.edit("Edited old question");f.context.historicalAskSeed={...seed,nonce:2,question:"New question"};f.run();assert.equal(f.input,"New question");
});
test("preserved edited draft remains historical and clears at a later slice change",()=>{
 const f=fixture();f.edit("Edited snapshot question");f.context.historicalAskSeed=null;f.run();assert.equal(f.input,"Edited snapshot question");f.context.activeSliceKey="slice-b";f.run();assert.equal(f.input,"");
});
