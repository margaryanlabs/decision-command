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
  assert.match(source,/localStorage\.setItem\(DRAWING_KEY, JSON\.stringify\(flattenDrawingHistories\(histories\)\)\)/);
  assert.match(source,/\[storageReady, storageError, histories\]\)/);
  assert.match(source,/pendingWorkspaceRef\.current=\{symbol,interval,views\}/);
  assert.match(source,/localStorage\.setItem\(WORKSPACE_KEY,JSON\.stringify\(payload\)\)/);
  assert.doesNotMatch(source,/pendingWorkspaceRef\.current=JSON\.stringify/);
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
