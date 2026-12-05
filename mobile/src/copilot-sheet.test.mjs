import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copilotSheetActive,sheetGeometry,nextSheetSize,sheetControlState,sheetDragTarget,beginSheetDrag,finishSheetDrag,sheetKeyTarget} from './copilot-sheet.mjs';
const pair={active:'charts',secondary:'ai'};
test('one conversation sheet only on narrow chart/AI pair',()=>{assert.equal(copilotSheetActive('half',false,pair),true);assert.equal(copilotSheetActive('half',true,pair),false);assert.equal(copilotSheetActive('half',false,{active:'ai',secondary:'markets'}),false);assert.equal(copilotSheetActive(null,false,pair),false);assert.equal(copilotSheetActive('half',false,{active:'ai',secondary:'charts'}),true)});
test('sheet stays within measured main and keyboard viewport',()=>{const bounds={left:12,right:12,bottom:55,height:700};assert.deepEqual(sheetGeometry(bounds,'half'),{left:12,right:12,bottom:55,height:392,effective:'half'});assert.equal(sheetGeometry(bounds,'peek').height,84);assert.equal(sheetGeometry(bounds,'full').height,700);assert.equal(sheetGeometry({...bounds,height:180},'half',true).height,180);assert.equal(sheetGeometry(bounds,'half',true).effective,'full');assert.equal(sheetGeometry({...bounds,height:0},'full'),null)});
test('drag uses deliberate thresholds and bounded stops',()=>{assert.equal(nextSheetSize('half',-35),'half');assert.equal(nextSheetSize('half',-36),'full');assert.equal(nextSheetSize('full',-100),'full');assert.equal(nextSheetSize('half',36),'peek');assert.equal(nextSheetSize('peek',100),'peek')});

test('subpixel viewport cannot expose zero-height sheet',()=>{assert.equal(sheetGeometry({left:0,right:0,bottom:0,height:.5},'full'),null)});

test('keyboard expansion keeps the selected stop rather than persisting full',()=>{
 const bounds={left:0,right:0,bottom:0,height:700};
 assert.deepEqual(sheetControlState('half',sheetGeometry(bounds,'half',true).effective),{preferred:'half',effective:'full',temporaryFull:true});
 assert.deepEqual(sheetControlState('half',sheetGeometry(bounds,'half',false).effective),{preferred:'half',effective:'half',temporaryFull:false});
 assert.deepEqual(sheetControlState('peek',sheetGeometry(bounds,'peek',true).effective),{preferred:'peek',effective:'peek',temporaryFull:false});
 assert.equal(sheetControlState(null,'full'),null);
});
test('drag operates on the preferred stop and respects invalid or small movements',()=>{
 assert.equal(sheetDragTarget('half',100,60),'full');assert.equal(sheetDragTarget('half',100,140),'peek');assert.equal(sheetDragTarget('half',100,120),'half');assert.equal(sheetDragTarget('half',100,NaN),'half');
});

const handle={left:12,top:240,width:320,height:44};
const dragInput={id:1,y:260,preferred:'half',effective:'half',rect:handle};
test('sheet drag commits only for matching pointer and unchanged geometry',()=>{
 const drag=beginSheetDrag(dragInput);assert.equal(finishSheetDrag(drag,{...dragInput,y:210}),'full');
 assert.equal(finishSheetDrag(drag,{...dragInput,y:310}),'peek');
 assert.equal(finishSheetDrag(drag,{...dragInput,y:210,rect:{...handle,top:240.5}}),'full');
 assert.equal(finishSheetDrag(drag,{...dragInput,y:210,id:2}),'half');
});
test('fold resize, keyboard change or user stop change retires old drag',()=>{
 const drag=beginSheetDrag(dragInput);
 for(const patch of [{rect:{...handle,width:700}},{rect:{...handle,top:180}},{effective:'full'},{rect:null},{y:NaN}])assert.equal(finishSheetDrag(drag,{...dragInput,y:210,...patch}),'half');
 assert.equal(finishSheetDrag(drag,{...dragInput,y:210,preferred:'peek'}),'peek');
});
test('invalid coordinate system never admits a drag',()=>{
 for(const patch of [{id:NaN},{id:-1},{y:Infinity},{rect:{...handle,width:0}},{rect:{...handle,top:NaN}},{preferred:'bad'}])assert.equal(beginSheetDrag({...dragInput,...patch}),null);
 assert.equal(finishSheetDrag(null,dragInput),'half');
});

test('peek reserves a readable control strip but remains bounded by viewport',()=>{const b={left:0,right:0,bottom:0,height:700};assert.equal(sheetGeometry(b,'peek').height,84);assert.equal(sheetGeometry({...b,height:40},'peek').height,40)});
test('accessible slider keys select discrete preferred stops and ignore unrelated input',()=>{for(const [key,target] of [['ArrowUp','full'],['ArrowRight','full'],['ArrowDown','peek'],['ArrowLeft','peek'],['Home','peek'],['End','full']])assert.equal(sheetKeyTarget('half',{key}),target);for(const patch of [{key:'Enter'},{isComposing:true},{ctrlKey:true},{altKey:true},{shiftKey:true},{metaKey:true},{defaultPrevented:true}])assert.equal(sheetKeyTarget('half',{key:'ArrowUp',...patch}),null);assert.equal(sheetKeyTarget('peek',{key:'ArrowDown'}),'peek');assert.equal(sheetKeyTarget('full',{key:'ArrowUp'}),'full');assert.equal(sheetKeyTarget(null,{key:'End'}),null)});
