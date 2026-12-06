import test from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {after} from 'node:test';
// Match staged dependency layout without modifying the immutable pinned tree.
const root=mkdtempSync(join(tmpdir(),'veto-mobile-analysis-'));
after(()=>rmSync(root,{recursive:true,force:true}));
cpSync(fileURLToPath(new URL('../.pinned-source/src',import.meta.url)),join(root,'src'),{recursive:true});
for(const name of ["auto-chart-analysis.ts","veto-charts-structure.ts","chart-renderer-evidence.ts"])cpSync(fileURLToPath(new URL('../.global-source/src/domain/'+name,import.meta.url)),join(root,'src/domain',name));
const load=name=>import(pathToFileURL(join(root,'src/domain',name)).href);
const {analyzeNativeFixedChart}=await load('auto-chart-analysis.ts');
const {analyzeChartStructure}=await load('veto-charts-structure.ts');
const {projectRendererEvidence,projectRendererLayers}=await load('chart-renderer-evidence.ts');
const span=3600000,end=1800000000000-Math.floor(1800000000000%span);
const rows=Array.from({length:90},(_,i)=>({openTime:end-(90-i)*span,closeTime:end-(89-i)*span-1,open:100,high:100,low:100,close:100,volume:1,trades:1}));
test('valid flat closed data remains READY, arithmetic overflow withholds directional evidence',()=>{
 const normal=analyzeNativeFixedChart(rows,'hyperliquid','1h',end);
 assert.equal(normal.status,'READY');assert.equal(normal.direction,'RANGE');
 const extreme=analyzeNativeFixedChart(rows.map(r=>({...r,open:1e308,high:1e308,low:1e308,close:1e308})),'hyperliquid','1h',end);
 assert.equal(extreme.status,'INSUFFICIENT');assert.equal(extreme.direction,null);assert.equal(extreme.atr14,null);assert.deepEqual(extreme.ema20,[]);
});
test('forming candle is not admitted before inclusive close plus one millisecond',()=>{
 assert.equal(analyzeNativeFixedChart(rows.slice(0,60),'hyperliquid','1h',rows[59].closeTime).status,'INSUFFICIENT');
 assert.equal(analyzeNativeFixedChart(rows.slice(0,60),'hyperliquid','1h',rows[59].closeTime+1).status,'READY');
});
test('market structure normalizes duplicate pivots and rejects foreign timestamps',()=>{
 const base=analyzeNativeFixedChart(rows,'hyperliquid','1h',end);
 const pivot={index:20,time:rows[20].closeTime,price:100};
 const clean={...base,confirmedHighs:[pivot],confirmedLows:[]};
 assert.deepEqual(analyzeChartStructure({...clean,confirmedHighs:[pivot,pivot,{...pivot,time:pivot.time+1},{...pivot,index:20.5}]}),analyzeChartStructure(clean));
});
test('renderer rejects foreign anchors and later evidence in historical viewport',()=>{
 const context={symbol:'BTC',interval:'1h',source:'Hyperliquid/candleSnapshot',asOf:end};
 const a=rows[10].closeTime,b=rows[13].closeTime,c=rows[40].closeTime;
 const object={id:'zone',kind:'support_zone',state:'ACTIVE',symbol:context.symbol,interval:context.interval,source:context.source,asOf:end,confirmedAt:b,price:100,anchors:[{time:a,confirmedAt:b,price:100}],candleRefs:[a,b,c]};
 assert.equal(projectRendererEvidence(rows,[object],context).projected.length,1);
 assert.deepEqual(projectRendererEvidence(rows,[{...object,anchors:[{...object.anchors[0],price:999}]}],context).withheldIds,['zone']);
 assert.deepEqual(projectRendererEvidence(rows,[{...object,asOf:end-1}],context).withheldIds,['zone']);
 const result=analyzeNativeFixedChart(rows,'hyperliquid','1h',end);
 assert.deepEqual(projectRendererLayers(result,[object],context,b).withheldIds,['zone']);
 assert.equal(projectRendererLayers(result,[object],context,c).layers.length,1);
});
