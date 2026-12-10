import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

// Run the component's actual effect with event-target and CSS fixtures.
const source=readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx",import.meta.url),"utf8");
const start=source.indexOf("  useEffect(() => {\n    const viewport = window.visualViewport;");
const end=source.indexOf("  useEffect(() => {",start+10);
assert.ok(start>=0&&end>start);
const code=source.slice(start,end);
function target(fields={}){
 const listeners=new Map();
 return {...fields,addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn);},removeEventListener:(name,fn)=>listeners.get(name)?.delete(fn),emit:name=>{for(const fn of listeners.get(name)??[])fn();},count:()=>[...listeners.values()].reduce((n,s)=>n+s.size,0)};
}
function fixture(hasViewport=true){
 const viewport=target({height:800,offsetTop:0});
 const window=target({innerHeight:800,visualViewport:hasViewport?viewport:undefined});
 const styles=new Map();
 const panel={style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},dataset:{}};
 let cleanup;
 runInNewContext(code,{window,panelRef:{current:panel},useEffect:fn=>{cleanup=fn();}});
 return {viewport,window,panel,styles,cleanup:()=>cleanup?.()};
}
function expectGeometry(f,height,inset){
 assert.equal(f.styles.get("--v11-visual-height"),height+"px");
 assert.equal(f.styles.get("--v11-keyboard-inset"),inset+"px");
 assert.equal(f.panel.dataset.keyboardOpen,String(inset>120));
}
test("initial and keyboard resize geometry",()=>{
 const f=fixture();expectGeometry(f,800,0);f.viewport.height=450;f.viewport.emit("resize");expectGeometry(f,450,350);
});
test("visual scroll updates inset even without a resize",()=>{
 const f=fixture();f.viewport.height=450;f.viewport.emit("resize");f.viewport.offsetTop=250;f.viewport.emit("scroll");expectGeometry(f,450,100);
});
test("layout resize updates geometry even if visual viewport dimensions are unchanged",()=>{
 const f=fixture();f.viewport.height=450;f.viewport.emit("resize");f.window.innerHeight=600;f.window.emit("resize");expectGeometry(f,450,150);
});
test("layout-only fallback supplies height and no inferred keyboard inset",()=>{
 const f=fixture(false);expectGeometry(f,800,0);f.window.innerHeight=500;f.window.emit("resize");expectGeometry(f,500,0);
});
test("cleanup removes listeners and transient geometry",()=>{
 const f=fixture();f.cleanup();assert.equal(f.window.count(),0);assert.equal(f.viewport.count(),0);assert.equal(f.styles.size,0);assert.equal(f.panel.dataset.keyboardOpen,undefined);f.viewport.emit("resize");f.window.emit("resize");assert.equal(f.styles.size,0);
});
