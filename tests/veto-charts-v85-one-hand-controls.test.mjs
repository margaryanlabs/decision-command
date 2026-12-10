import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const source=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const canvas=()=>source("src/components/charts/veto-charts-canvas.tsx");
const parent=()=>source("src/components/charts/veto-charts-experience.tsx");
const css=()=>source("src/components/charts/veto-charts-v85-one-hand.css");

test("V85 manual hit-line can start panning while an anchor retains its own capture",()=>{
  const s=canvas();
  const drawing=s.slice(s.indexOf("data-manual-line={d.kind}"),s.indexOf("data-manual-hit-line="));
  assert.ok(drawing.length>100);
  assert.doesNotMatch(drawing,/onPointerDown=\{\(e\) => e\.stopPropagation\(\)\}/);
  assert.match(s,/onPointerDownCapture=\{down\}/);
  assert.match(s,/onPointerMove=\{move\}/);
  assert.match(s,/onPointerUp=\{up\}/);
  assert.match(s,/onPointerDown=\{\(e\) => beginAnchorDrag\(e, d, index\)\}/);
  assert.match(s,/suppressClick\.current\s*=\s*true/);
  assert.match(s,/if \(!suppressClick\.current\) onSelectDrawing\(d\.id\)/);
});

test("V85 one-hand tools share exactly the original drawing state and Undo timeline",()=>{
  const c=canvas(),p=parent();
  assert.match(c,/data-v85-one-hand-tools="true"/);
  for(const tool of ["cursor","horizontal","trendline"])
    assert.match(c,new RegExp('data-v85-tool=\\{tool\\}'));
  assert.match(c,/onClick=\{\(\)=>onDrawingTool\(tool\)\}/);
  assert.match(c,/disabled=\{tool!=="cursor"&&\(!canEditDrawings\|\|!canAddDrawing\|\|!g\)\}/);
  assert.match(c,/data-v85-undo="true"/);
  assert.match(c,/disabled=\{!canUndoDrawing\}/);
  assert.match(c,/onClick=\{onUndoDrawing\}/);
  assert.match(p,/onDrawingTool=\{selectDrawingTool\}/);
  assert.match(p,/onShowDrawings=\{openMobileDrawingList\}/);
  assert.match(p,/changeDrawingHistory\(undoDrawingHistory\)/);
  assert.match(p,/history\.past\.length>0/);
  assert.match(p,/onClick=\{\(\) => selectDrawingTool\(tool\)\}/);
});

test("V85 saved drawings remain the existing owned list and are reachable from the footer",()=>{
  const c=canvas(),p=parent();
  assert.match(c,/data-v85-drawing-list="true"/);
  assert.match(c,/onClick=\{onShowDrawings\}/);
  assert.match(p,/setToolsExpanded\(true\)/);
  assert.match(p,/drawingsMenuRef\.current\.open=true/);
  assert.match(p,/document\.querySelector\("\.v10-user-drawings-menu"\)\?\.scrollIntoView/);
  assert.match(p,/setSelectedDrawingId\(drawing\.id\)/);
  assert.match(p,/renderableManualDrawings/);
  assert.doesNotMatch(c,/localStorage\.setItem|supabase\.from\(/);
});

test("V85 bigger Android hit targets do not cover or resize candle SVG",()=>{
  const sheet=css(),c=canvas(),p=parent();
  assert.match(p,/veto-charts-v85-one-hand\.css/);
  assert.match(sheet,/@media\(max-width:700px\)/);
  assert.match(sheet,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(sheet,/min-height:48px;height:48px/);
  assert.match(sheet,/min-height:40px!important;height:40px!important/);
  assert.match(sheet,/min-height:44px/);
  assert.match(sheet,/min-width:44px;flex-basis:44px/);
  assert.match(sheet,/display:none!important/);
  assert.doesNotMatch(sheet,/(^|[;{])\s*position\s*:\s*fixed\b|height:\s*\d+vh|\.v10-chart\{/m);
  assert.match(c,/data-v85-zoom-controls="true"/);
  assert.match(c,/role="group"/);
  assert.match(c,/aria-pressed=\{drawingTool===tool\}/);
});

test("V85 manual tool actions do not bypass authorization or Replay integrity",()=>{
  const c=canvas(),p=parent();
  assert.match(p,/canUndoDrawing=\{!replay&&!storageError&&storageReady&&history\.past\.length>0\}/);
  assert.match(p,/onUndoDrawing=\{\(\)=>\{if\(!replay&&!storageError&&storageReady\)/);
  assert.match(p,/drawingTool=\{replay \|\| storageError \|\| !storageReady \|\| !canAddDrawing \? "cursor" : drawingTool\}/);
  assert.match(c,/disabled=\{tool!=="cursor"&&\(!canEditDrawings\|\|!canAddDrawing\|\|!g\)\}/);
  assert.match(p,/if\(tool!=="cursor"\)\{\s*setSelectedDrawingId\(null\)/);
});


test("V85 capacity and unavailable storage fail closed without blocking cursor recovery",()=>{
  const c=canvas(),p=parent();
  const disabled=c.match(/disabled=\{(tool!=="cursor"&&\(!canEditDrawings\|\|!canAddDrawing\|\|!g\))\}/)?.[1];
  const effective=p.match(/drawingTool=\{(replay \|\| storageError \|\| !storageReady \|\| !canAddDrawing \? "cursor" : drawingTool)\}/)?.[1];
  assert.ok(disabled&&effective);
  const disable=new Function("tool","canEditDrawings","canAddDrawing","g","return "+disabled);
  const choose=new Function("replay","storageError","storageReady","canAddDrawing","drawingTool","return "+effective);
  for(const tool of ["cursor","horizontal","trendline"])for(const editable of [false,true])for(const capacity of [false,true])for(const geometry of [false,true]){
    assert.equal(disable(tool,editable,capacity,geometry),tool!=="cursor"&&!(editable&&capacity&&geometry));
  }
  for(const replay of [false,true])for(const error of [false,true])for(const ready of [false,true])for(const capacity of [false,true]){
    assert.equal(choose(replay,error,ready,capacity,"trendline"),!replay&&!error&&ready&&capacity?"trendline":"cursor");
  }
  assert.match(c,/if \(!bar \|\| !canAddDrawing \|\| !canEditDrawings \|\| replaying\) return;/);
  assert.match(p,/canAddDrawing=\{canAddDrawing\}/);
});
