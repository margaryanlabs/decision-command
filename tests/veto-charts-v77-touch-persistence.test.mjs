import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {sameChartViewport} from "../src/domain/chart-viewport.ts";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("identical pan frames never require another React viewport update",()=>{
  const previous={count:48,endTime:null,futureBars:12};
  assert.equal(sameChartViewport(previous,{...previous}),true);
  assert.equal(sameChartViewport({count:40,endTime:null},{count:40,endTime:null,futureBars:0}),true);
  assert.equal(sameChartViewport(previous,{...previous,count:49}),false);
  assert.equal(sameChartViewport(previous,{...previous,endTime:1760000000000}),false);
  assert.equal(sameChartViewport(previous,{...previous,futureBars:13}),false);
});
test("coalesced touch persistence is decoupled from manual drawing ledger",()=>{
  const source=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(source,/if\(sameChartViewport\(current\.viewport,viewport\)\)return old/);
  assert.match(source,/const serialized=JSON\.stringify\(flattenDrawingHistories\(histories\)\);\s*localStorage\.setItem\(DRAWING_KEY,serialized\);\s*if\(localStorage\.getItem\(DRAWING_KEY\)!==serialized\)throw new Error\("DRAWING_STORE_READBACK_FAILED"\)/);
  assert.match(source,/if\(baseline===undefined\|\|localStorage\.getItem\(WORKSPACE_KEY\)!==baseline\)throw new Error\("WORKSPACE_STORE_CONFLICT"\)/);
  assert.match(source,/localStorage\.setItem\(WORKSPACE_KEY,payload\);\s*if\(localStorage\.getItem\(WORKSPACE_KEY\)!==payload\)throw new Error\("WORKSPACE_STORE_READBACK_FAILED"\)/);
  assert.match(source,/\[storageReady, storageError, histories\]\)/);
  assert.match(source,/pendingWorkspaceRef\.current=JSON\.stringify\(\{symbol,interval,views\}\)/);
  assert.match(source,/workspaceTimerRef\.current=window\.setTimeout\(\(\)=>flushWorkspace\(\),220\)/);
  assert.match(source,/window\.addEventListener\("pagehide",flushWorkspace\)/);
  assert.match(source,/document\.addEventListener\("visibilitychange",onHidden\)/);
});
test("no gesture frame makes the trade view execute order or modify research data",()=>{
  const source=read("src/components/charts/veto-charts-experience.tsx");
  const anchor=source.indexOf("const onViewport = useCallback");
  assert.ok(anchor>=0);
  const end=source.indexOf("  useEffect(() =>",anchor);
  const handler=source.slice(anchor,end);
  assert.match(handler,/setViews\(/);
  assert.doesNotMatch(handler,/fetch\(|upsert\(|insert\(|setHistories\(|setReplay\(/);
});


test("V77 workspace flush never overwrites changed storage or silently accepts failed readback",()=>{
  const source=read("src/components/charts/veto-charts-experience.tsx");
  const body=source.match(/const flushWorkspace=useCallback\(\(\)=>\{\n([\s\S]*?)\n  \},\[\]\);/)?.[1];
  assert.ok(body);
  const flush=new Function("workspaceTimerRef","pendingWorkspaceRef","workspaceStoredRef","window","localStorage","WORKSPACE_KEY","setStorageError",body);
  for(const mode of ["valid","conflict","unhydrated","failed-readback","empty"]){
    const timer={current:7}, pending={current:mode==="empty"?null:"new"}, stored={current:mode==="unhydrated"?undefined:"old"};
    let bytes=mode==="conflict"?"other-tab":"old", writes=0, errors=0, cleared=0;
    flush(timer,pending,stored,{clearTimeout:id=>{assert.equal(id,7);cleared++;}},
      {getItem:()=>bytes,setItem:(k,value)=>{writes++;if(mode!=="failed-readback")bytes=value;}},
      "workspace",flag=>{assert.equal(flag,true);errors++;});
    assert.equal(timer.current,null);
    assert.equal(pending.current,null);
    assert.equal(cleared,1);
    assert.equal(writes,mode==="valid"||mode==="failed-readback"?1:0);
    assert.equal(errors,["conflict","unhydrated","failed-readback"].includes(mode)?1:0);
    assert.equal(bytes,mode==="valid"?"new":mode==="conflict"?"other-tab":"old");
    assert.equal(stored.current,mode==="valid"?"new":mode==="empty"?"old":undefined);
  }
});
