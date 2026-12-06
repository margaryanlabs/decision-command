import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptanceStages,supportedNode,machineAcceptance,stageEnvironment,validBrowserReceipt,releaseInputBlocker} from './release-acceptance-policy.mjs';
test('release uses the package Node minimum',()=>{
 for(const x of ['v22.16.0','v22.21.0','v20.99.99','bad','22.21.1-rc.1'])assert.equal(supportedNode(x),false);
 for(const x of ['v22.21.1','v22.22.0','v24.0.0'])assert.equal(supportedNode(x),true);
});
test('missing or blocked stages cannot produce machine PASS',()=>{
 const rows=acceptanceStages.map(({id})=>({id,state:'PASS'}));assert.equal(machineAcceptance(rows),'PASS');
 assert.equal(machineAcceptance(rows.slice(0,-1)),'HOLD');assert.equal(machineAcceptance(rows.map(r=>r.id==='BROWSER'?{...r,state:'BLOCKED'}:r)),'HOLD');assert.equal(machineAcceptance([]),'HOLD');
});
test('live acceptance cannot inherit disabled performance and touch checks',()=>{
 const flags={VETO_MOBILE_CHART_LIVE_QA:'false',VETO_MOBILE_CHART_PERF_QA:'false',VETO_MOBILE_CHART_INTERACTION_QA:'false'};
 const actual=stageEnvironment(flags,'/qa',true);
 for(const key of Object.keys(flags)){assert.equal(actual[key],'true');assert.equal(flags[key],'false');assert.equal(stageEnvironment({},'/qa',false)[key],'false');}
 assert.equal(actual.VETO_MOBILE_QA_SCREENSHOTS,'/qa');
});

test('duplicated, reordered or unknown stages never satisfy the release gate',()=>{const rows=acceptanceStages.map(({id})=>({id,state:'PASS'}));assert.equal(machineAcceptance([...rows,rows[0]]),'HOLD');assert.equal(machineAcceptance([...rows].reverse()),'HOLD');assert.equal(machineAcceptance(rows.map((r,i)=>i===1?rows[0]:r)),'HOLD')});
const start='2026-12-04T10:00:00.000Z',finish='2026-12-04T10:10:00.000Z';
const meta={schema:1,browserVersion:'test-browser',startedAt:start,finishedAt:finish};
const frames={frames:60,durationMs:1000,fps:60,p95FrameMs:17,maxFrameMs:20,over33Ms:0};
const plots=[{width:200,height:300,candles:20,close:100,observed:true}];
const perf={...meta,status:'MEASURED',cases:[[320,800],[390,844],[720,800],[1280,900],[1920,900]].flatMap(([width,height])=>[1,2,4].map(count=>({width,height,count,status:'MEASURED',compact:width<720,layoutMs:10,readyMs:20,plots:Array.from({length:width<720?1:count},()=>plots[0]),idle:frames,pointerSweep:frames})))};
test('browser performance receipt requires exact current matrix and observed measurements',()=>{assert.equal(validBrowserReceipt('performance',perf,start,finish),true);for(const bad of [{...perf,finishedAt:undefined},{...perf,startedAt:'2026-12-03T10:00:00Z'},{...perf,cases:perf.cases.map((x,i)=>i===1?perf.cases[0]:x)},{...perf,cases:perf.cases.map((x,i)=>i===0?{...x,plots:[]}:x)},{...perf,cases:perf.cases.map((x,i)=>i===0?{...x,idle:{...frames,fps:NaN}}:x)}])assert.equal(validBrowserReceipt('performance',bad,start,finish),false)});
const viewport={bars:42,end:1000,snapshot:1000,interval:'1h',low:100,high:110,scale:'auto',visible:42,observed:true};
const interactions={...meta,status:'PASS',cases:[
 {name:'horizontal-touch-pan',status:'PASS',result:{before:viewport,after:{...viewport,end:900}}},
 {name:'horizontal-two-finger-pinch',status:'PASS',result:{before:viewport,after:{...viewport,bars:30}}},
 {name:'manual-scale-and-reset',status:'PASS',result:{manual:{...viewport,scale:'manual'},after:viewport}},
 {name:'resize-cancels-stale-pointer',status:'PASS',result:{before:viewport,after:viewport}},
 {name:'workspace-navigation-recovery',status:'PASS',result:{before:viewport,after:{...viewport,snapshot:1100}}}
]};
test('interaction receipt requires every distinct completed gesture and actual timestamps',()=>{
 assert.equal(validBrowserReceipt('interaction',interactions,start,finish),true);
 assert.equal(validBrowserReceipt('interaction',{...interactions,cases:interactions.cases.map(()=>interactions.cases[0])},start,finish),false);
 assert.equal(validBrowserReceipt('interaction',{...interactions,finishedAt:undefined},start,finish),false);
 assert.equal(validBrowserReceipt('interaction',{...interactions,cases:interactions.cases.map((x,i)=>i===0?{...x,status:'BLOCKED'}:x)},start,finish),false);
});
test('gesture PASS labels cannot substitute for observed geometry or expected viewport transitions',()=>{
 for(const [index,result] of [[0,{before:{},after:{}}],[0,{before:viewport,after:viewport}],[1,{before:viewport,after:viewport}],[2,{manual:viewport,after:viewport}],[3,{before:viewport,after:{...viewport,end:900}}],[4,{before:viewport,after:{...viewport,snapshot:999,end:999}}],[4,{before:viewport,after:{...viewport,interval:'4h'}}],[0,{before:viewport,after:{...viewport,end:900,observed:false}}]]){
  const cases=interactions.cases.map((x,i)=>i===index?{...x,result}:x);
  assert.equal(validBrowserReceipt('interaction',{...interactions,cases},start,finish),false);
 }
});

test('release input rejects untracked or changed source and unreviewed dependency lock',()=>{
 const ready={status:'',lockTracked:true,lockHash:'a'.repeat(64)};
 assert.equal(releaseInputBlocker(ready),null);
 for(const status of ['?? mobile/src/hidden.jsx',' M mobile/src/main.jsx',null])assert.equal(releaseInputBlocker({...ready,status}),'CLEAN_CHECKOUT_REQUIRED');
 assert.equal(releaseInputBlocker({...ready,lockTracked:false}),'TRACKED_MOBILE_LOCK_REQUIRED');
 for(const lockHash of [null,'a'.repeat(40),'g'.repeat(64)])assert.equal(releaseInputBlocker({...ready,lockHash}),'MOBILE_LOCK_HASH_REQUIRED');
});
