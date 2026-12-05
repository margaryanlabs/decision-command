import test from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {after} from 'node:test';
const root=mkdtempSync(join(tmpdir(),'veto-mobile-draw-'));
after(()=>rmSync(root,{recursive:true,force:true}));
cpSync(fileURLToPath(new URL('../.pinned-source/src',import.meta.url)),join(root,'src'),{recursive:true});
cpSync(fileURLToPath(new URL('../.global-source/src/domain/chart-drawings.ts',import.meta.url)),join(root,'src/domain/chart-drawings.ts'));
const {currentDrawingDraft,drawingsForChartSlice}=await import(pathToFileURL(join(root,'src/domain/chart-drawings.ts')).href);
const point={time:100,price:12},draft={tool:'trendline',point},observed=new Set([100]);
test('two-anchor draft is retained only under its original tool and permissions',()=>{
 assert.equal(currentDrawingDraft(draft,'trendline',true,true,false,observed),point);
 for(const args of [['rectangle',true,true,false,observed],['cursor',true,true,false,observed],['trendline',false,true,false,observed],['trendline',true,false,false,observed],['trendline',true,true,true,observed],['trendline',true,true,false,new Set()]])assert.equal(currentDrawingDraft(draft,...args),null);
});
test('invalid anchor and one-anchor tool are never admitted',()=>{
 for(const p of [{time:100,price:0},{time:100,price:Infinity},{time:100.5,price:1}])assert.equal(currentDrawingDraft({...draft,point:p},'trendline',true,true,false,observed),null);
 assert.equal(currentDrawingDraft({tool:'horizontal',point},'horizontal',true,true,false,observed),null);
});
test('replay does not fabricate historical manual drawing provenance',()=>{
 const saved=[{id:'saved',points:[point]}];assert.deepEqual(drawingsForChartSlice(saved,true),[]);assert.deepEqual(drawingsForChartSlice(saved,false),saved);assert.equal(saved.length,1);
});
