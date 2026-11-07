import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V50 retries a failed catalog only as unverified until new metadata confirms identities",()=>{
  const src=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(src,/const \[catalogReload, setCatalogReload\] = useState\(0\)/);
  assert.match(src,/lastCatalogAttemptRef\.current = Date\.now\(\)/);
  assert.match(src,/setCatalogStatus\("loading"\);\s*setPerpOk\(false\);\s*setSpotOk\(false\);/);
  assert.match(src,/if \(!mounted \|\| controller\.signal\.aborted\) return;\s*setMarkets\(result\.markets\)/);
  assert.match(src,/result\.perpOk && result\.spotOk \? "ready" : "degraded"/);
  assert.match(src,/setCatalogStatus\("degraded"\)/);
  assert.match(src,/\}, \[catalogReload\]\);/);
});

test("Android resume and reconnection wake stale source and catalog without event storms",()=>{
  const src=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(src,/if \(document\.visibilityState === "hidden" \|\| !navigator\.onLine\) return/);
  assert.match(src,/shouldPollAfterResume\(now, lastResumePollRef\.current, networkRestored\)/);
  assert.match(src,/lastResumePollRef\.current = now/);
  assert.match(src,/setClock\(now\);\s*setReload\(value => value \+ 1\)/);
  assert.match(src,/shouldRecheckCatalogAfterResume\(\s*catalogStatus, now, lastCatalogAttemptRef\.current, networkRestored,/);
  assert.match(src,/const onOffline = \(\) => \{ connectivityLostRef\.current = true; \}/);
  assert.match(src,/window\.addEventListener\("offline", onOffline\)/);
  assert.match(src,/window\.removeEventListener\("offline", onOffline\)/);
  for(const name of ["online","focus","visibilitychange"]){
    assert.ok(src.includes('addEventListener("'+name+'", onResume)'));
    assert.ok(src.includes('removeEventListener("'+name+'", onResume)'));
  }
  assert.match(src,/useEffect\(\(\) => \{\s*let cancelled = false,\s*busy = false/);
  assert.match(src,/requestController\.abort\(\)/);
  assert.match(src,/old\.key === key \? old\.rows : \[\]/);
  assert.match(src,/current\.failed \|\| current\.pending \|\| !isChartSourceFetchRecent/);
});

test("market picker has a real retry button and never labels missing Spot as verified",()=>{
  const picker=read("src/components/charts/veto-market-picker.tsx");
  const terminal=read("src/components/charts/veto-terminal-v18.tsx");
  const css=read("src/components/charts/veto-market-explorer.css");
  assert.match(picker,/onRetry\?: \(\) => void/);
  assert.match(picker,/const current = resolveVerifiedSelectedMarket\(coin, markets, perpOk, spotOk\)/);
  assert.match(picker,/data-market-verified=\{current \? "true" : "false"\}/);
  assert.match(picker,/status === "degraded" && <div className="v43-market-warning">/);
  assert.match(picker,/className="v50-catalog-retry"/);
  assert.match(picker,/onClick=\{onRetry\}/);
  assert.match(picker,/Повторить загрузку каталога/);
  assert.match(terminal,/onRetryCatalog: \(\) => void/);
  assert.match(terminal,/onRetry=\{onRetryCatalog\}/);
  assert.match(css,/\.v50-catalog-retry\s*\{\s*flex:none;min-height:40px/);
});

test("existing source and replay integrity guarantees are not weakened by resuming",()=>{
  const src=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(src,/const requestStartedAt = Date\.now\(\)/);
  assert.match(src,/closedAutoChartCandles\(rows, interval, requestStartedAt - 1\)/);
  assert.match(src,/setSource\(\{ key, rows: observedClosedRows, fetchedAt: now, pending: false, failed: false \}\)/);
  assert.match(src,/let timeout: number \| undefined;/);
  assert.match(src,/15_000/);
  assert.match(src,/setReplay\(null\)/);
  assert.match(src,/replay \? null : current\.fetchedAt/);
});
