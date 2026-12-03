import {test} from 'node:test';
import assert from 'node:assert/strict';
import {workspaceBounds,applyWorkspaceMeasurement,clearWorkspaceMeasurement} from './workspace-bounds.mjs';
const rect=(left,top,right,bottom)=>({left,top,right,bottom});
test('single pane measures global header and navigation exactly once',()=>{
 assert.deepEqual(workspaceBounds(rect(0,56,390,780),rect(12,90,378,1200),rect(0,0,390,844),{width:390,height:844}),{left:12,right:12,bottom:64,height:724});
});
test('fold split constrains overlays to chart pane',()=>{
 assert.deepEqual(workspaceBounds(rect(0,56,720,744),rect(360,90,708,900),rect(0,0,720,800),{width:720,height:800}),{left:360,right:12,bottom:56,height:688});
});
test('visual keyboard inset is not counted twice',()=>{
 assert.deepEqual(workspaceBounds(rect(0,56,390,520),rect(12,90,378,1200),rect(0,0,390,520),{width:390,height:844}),{left:12,right:12,bottom:324,height:464});
});
test('hidden and disjoint geometry is rejected',()=>{
 assert.equal(workspaceBounds(rect(0,56,390,780),rect(0,0,0,0),rect(0,0,390,844),{width:390,height:844}),null);
 assert.equal(workspaceBounds(rect(0,56,390,780),rect(12,90,378,900),rect(0,790,390,844),{width:390,height:844}),null);
});

const fakeHost=()=>{const props=new Map(),writes=[];return {dataset:{},props,writes,style:{getPropertyValue:k=>props.get(k)??'',setProperty:(k,v)=>{writes.push(k);props.set(k,v)},removeProperty:k=>{writes.push(k);props.delete(k)}}}};
test('invalid visual geometry clears stale sheet bounds while preserving current pane mode',()=>{
 const host=fakeHost(),bounds={left:360,right:12,bottom:56,height:688};
 assert.equal(applyWorkspaceMeasurement(host,348,bounds),true);
 assert.equal(host.props.get('--mobile-workspace-left'),'360px');
 assert.equal(applyWorkspaceMeasurement(host,390,null),false);
 assert.equal(host.dataset.workspaceMeasured,undefined);
 assert.equal(host.dataset.paneCompact,'true');
 assert.equal(host.props.size,0);
});
test('fold collapse and re-expansion do not reuse stale overlay coordinates',()=>{
 const host=fakeHost();
 applyWorkspaceMeasurement(host,360,{left:360,right:0,bottom:56,height:688});
 assert.equal(applyWorkspaceMeasurement(host,0,null),false);
 assert.deepEqual(host.dataset,{});
 assert.equal(host.props.size,0);
 assert.equal(applyWorkspaceMeasurement(host,1024,{left:0,right:0,bottom:60,height:700}),true);
 assert.equal(host.dataset.paneCompact,'false');
 assert.equal(host.dataset.chartGridCompact,'false');
 assert.equal(host.props.get('--mobile-workspace-left'),'0px');
 clearWorkspaceMeasurement(host);
 assert.deepEqual(host.dataset,{});
 assert.equal(host.props.size,0);
});

test('identical measurements do not rewrite CSS properties',()=>{
 const host=fakeHost(),bounds={left:12,right:12,bottom:64,height:724};
 applyWorkspaceMeasurement(host,366,bounds);
 assert.equal(host.writes.length,4);
 for(let i=0;i<100;i++)applyWorkspaceMeasurement(host,366,{...bounds});
 assert.equal(host.writes.length,4);
});
test('resize updates only changed geometry and invalidation clears once',()=>{
 const host=fakeHost(),bounds={left:12,right:12,bottom:64,height:724};
 applyWorkspaceMeasurement(host,366,bounds);
 host.writes.length=0;
 applyWorkspaceMeasurement(host,366,{...bounds,height:700});
 assert.deepEqual(host.writes,['--mobile-workspace-height']);
 applyWorkspaceMeasurement(host,366,null);
 assert.equal(host.writes.length,5);
 applyWorkspaceMeasurement(host,366,null);
 clearWorkspaceMeasurement(host);
 assert.equal(host.writes.length,5);
});

test('overscroll and viewport offsets clip fixed overlay coordinates to screen',()=>{assert.deepEqual(workspaceBounds(rect(-12,-20,404,860),rect(-8,-40,405,1000),rect(-4,-5,400,855),{width:390,height:844}),{left:0,right:0,bottom:0,height:844});assert.deepEqual(workspaceBounds(rect(0,56,720,744),rect(360,90,708,900),rect(380,100,650,500),{width:720,height:800}),{left:380,right:70,bottom:300,height:400})});
test('invalid source coordinates cannot be masked by clipping',()=>{assert.equal(workspaceBounds(rect(0,56,Infinity,744),rect(360,90,708,900),rect(0,0,720,800),{width:720,height:800}),null);assert.equal(workspaceBounds(null,null,null,null),null);assert.equal(workspaceBounds(rect(0,0,1,1),rect(0,0,1,1),rect(0,0,1,1),{width:0,height:0}),null)});
