import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";

// Execute the component's actual hook with controlled state/effect fixtures.
// This is not a React renderer or a real browser concurrency test.
const source=readFileSync(new URL("../src/components/charts/veto-chart-workspace.tsx",import.meta.url),"utf8");
const start=source.indexOf("export function useChartWorkspace("),end=source.indexOf("\ntype CandleSnapshot",start);
assert.ok(start>=0&&end>start);
const hook=stripTypeScriptTypes(source.slice(start,end).replace("export function", "function"));
const defaults={size:1,linked:true,layouts:{2:[{market:null,interval:"1h"}],4:[{market:null,interval:"15m"},{market:null,interval:"1h"},{market:null,interval:"1d"}]}};
const four={...defaults,size:4,linked:false,layouts:{...defaults.layouts,4:[{market:"ETH",interval:"15m"},{market:"SOL",interval:"1h"},{market:"BTC",interval:"1d"}]}};
function fixture(raw,{readFails=false,write="normal"}={}){
 let value=raw,writes=0,index=0,dirty=false,effects=[],result;
 const slots=[];
 const context={CHART_WORKSPACE_KEY:"comparison",readChartWorkspace:v=>v??defaults,
  localStorage:{getItem:()=>{if(readFails)throw Error("denied");return value;},setItem:(_k,v)=>{writes++;if(write==="throw")throw Error("quota");if(write==="normal")value=v;}},
  useState:initial=>{const i=index++;if(!slots[i])slots[i]={value:typeof initial==="function"?initial():initial};return [slots[i].value,v=>{const next=typeof v==="function"?v(slots[i].value):v;if(!Object.is(next,slots[i].value)){slots[i].value=next;dirty=true;}}];},
  useRef:initial=>{const i=index++;if(!slots[i])slots[i]={current:initial};return slots[i];},
  useEffect:(fn,deps)=>{const i=index++;if(!slots[i]||deps.some((v,j)=>!Object.is(v,slots[i].deps[j]))){slots[i]={deps};effects.push(fn);}}};
 const use=runInNewContext(hook+"\nuseChartWorkspace;",context);
 function render(){for(let pass=0;pass<12;pass++){dirty=false;index=0;effects=[];result=use();for(const effect of effects)effect();if(!dirty)return;}throw Error("fixture did not settle");}
 render();
 return {get value(){return value;},get writes(){return writes;},get status(){return result[2];},get workspace(){return result[0];},external:v=>{value=v;},change:v=>{result[1](v);render();}};
}
test("valid four-pane layout is restored and later edits persist",()=>{
 const f=fixture(JSON.stringify(four));assert.equal(f.status,"saved");assert.deepEqual(JSON.parse(JSON.stringify(f.workspace)),four);
 f.change({...four,size:2});assert.equal(f.status,"saved");assert.deepEqual(JSON.parse(f.value),{...four,size:2});
});
test("corrupt stored JSON is not overwritten by fallback layout",()=>{
 const f=fixture("{bad json");assert.equal(f.status,"unavailable");assert.equal(f.writes,0);assert.equal(f.value,"{bad json");
 f.change(four);assert.equal(f.writes,0);assert.equal(f.value,"{bad json");
});
test("storage read failure does not authorize a fallback write",()=>{
 const f=fixture(JSON.stringify(four),{readFails:true});assert.equal(f.status,"unavailable");assert.equal(f.writes,0);f.change(defaults);assert.equal(f.writes,0);
});
test("external replacement or deletion stops later local writes",()=>{
 for(const raw of [null,"other tab"]){const f=fixture(JSON.stringify(four));const before=f.writes;f.external(raw);f.change({...four,size:2});assert.equal(f.status,"unavailable");assert.equal(f.value,raw);assert.equal(f.writes,before);f.change(defaults);assert.equal(f.writes,before);}
});
test("empty storage permits initialization; failed write stays closed",()=>{
 const empty=fixture(null);assert.equal(empty.status,"saved");assert.deepEqual(JSON.parse(empty.value),defaults);
 for(const write of ["ignore","throw"]){const f=fixture(null,{write});assert.equal(f.status,"unavailable");assert.equal(f.writes,1);f.change(four);assert.equal(f.writes,1);}
});
