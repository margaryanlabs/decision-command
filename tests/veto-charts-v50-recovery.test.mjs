import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  buildChartSourceReceipt, isChartCloseCurrent, nextChartCandlePollDelay,
} from "../src/domain/chart-source-receipt.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V50 retries a failed catalog only as unverified until new metadata confirms identities",()=>{
  const src=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(src,/const \[catalogReload, setCatalogReload\] = useState\(0\)/);
  assert.match(src,/lastCatalogAttemptRef\.current = Date\.now\(\)/);
  assert.match(src,/setCatalogStatus\("loading"\);\s*setPerpOk\(false\);\s*setSpotOk\(false\);/);
  assert.match(src,/onProgress\(result\) \{\s*if \(!mounted\) return;\s*setMarkets\(result\.markets\)/);
  assert.match(src,/result\.coverageComplete \? "ready" : "degraded"/);
  assert.match(src,/setCatalogStatus\("degraded"\)/);
  assert.match(src,/\}, \[catalogReload, binanceDataApproved\]\);/);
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
  assert.match(src,/if \(requestedSavedMarket\|\|extendedResearch!==null\) return;\s*let cancelled = false,\s*busy = false/);
  assert.match(src,/\}, \[key, symbol, interval, reload, binanceSelected, selectedIdentityReady, selectedBinanceCatalogStatus, requestedSavedMarket,professionalPreview,candleVenue,extendedResearch\]\);/);
  assert.match(src,/if \(binanceSelected && !selectedIdentityReady\) \{[\s\S]*?return;\s*\}\s*const recover =/);
  assert.match(src,/cancelled = true;\s*requestRestRecovery\.current = null;[\s\S]*?controller\?\.abort\(\)/);
  assert.match(src,/requestController\.abort\(\)/);
  assert.match(src,/old\.key === key \? old\.rows : \[\]/);
  assert.match(src,/current\.failed \|\| current\.pending \|\| !isChartSourceFetchRecent/);
});

test("normal candle polling refuses pending saved-market and extended-research contexts",()=>{
  const src=read("src/components/charts/veto-charts-experience.tsx");
  const gate=src.match(/if \((requestedSavedMarket\|\|extendedResearch!==null)\) return;\s*let cancelled = false/)?.[1];
  assert.ok(gate);
  const blocked=new Function("requestedSavedMarket","extendedResearch","return Boolean("+gate+")");
  for(const market of [null,"BTC","BINANCE:USDM:BTCUSDT"]){
    for(const research of [null,"1W","1M"]){
      assert.equal(blocked(market,research),market!==null||research!==null);
    }
  }
});

test("market picker has a real retry button and never labels missing Spot as verified",()=>{
  const picker=read("src/components/charts/veto-market-picker.tsx");
  const terminal=read("src/components/charts/veto-terminal-v18.tsx");
  const css=read("src/components/charts/veto-market-explorer.css");
  assert.match(picker,/onRetry\?: \(\) => void/);
  assert.match(picker,/const current = verified\(coin\)/);
  assert.match(picker,/data-market-verified=\{current \? "true" : "false"\}/);
  assert.match(picker,/sourceWarnings\.length > 0/);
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
  assert.match(src,/closedAutoChartCandles\(rows, interval, requestStartedAt\)/);
  assert.match(src,/reconcileClosedCandles\(confirmed, observedClosedRows, proposed, interval\)/);
  assert.match(src,/fetchedAt: merged\.accepted \? now :/);
  assert.match(src,/let timeout: number \| undefined;/);
  assert.match(src,/15_000/);
  assert.match(src,/setReplay\(null\)/);
  assert.match(src,/replay \? null : current\.fetchedAt/);
});


test("close-boundary polling uses UTC, retries briefly and returns to normal cadence", () => {
  const span = 300_000;
  const boundary = 6_000 * span;
  const previous = boundary - span - 1;
  const closed = boundary - 1;
  assert.equal(nextChartCandlePollDelay("5m", boundary - 1_000, previous, false), 3_000);
  assert.equal(isChartCloseCurrent(previous, "5m", boundary + 1_999), true);
  assert.equal(isChartCloseCurrent(previous, "5m", boundary + 2_000), false);
  assert.equal(isChartCloseCurrent(closed, "5m", boundary + 2_000), true);
  assert.equal(nextChartCandlePollDelay("5m", boundary + 2_100, previous, false), 5_000);
  assert.equal(nextChartCandlePollDelay("5m", boundary + 2_100, previous, true), 60_000);
  assert.equal(nextChartCandlePollDelay("5m", boundary + 30_000, previous, false), 60_000);
});

test("a recent HTTP response cannot make an overdue candle current", () => {
  const boundary = 1_800_000_000_000;
  const receipt = {
    status:"READY", replaying:false, loading:false, failed:false,
    interval:"5m", fetchedAt:boundary + 2_500, now:boundary + 3_000,
    lastCloseTime:boundary - 300_001,
  };
  assert.equal(buildChartSourceReceipt(receipt).state, "stale");
  const healthy = buildChartSourceReceipt({...receipt,lastCloseTime:boundary-1});
  assert.equal(healthy.state,"ready");
  assert.equal(healthy.closeAgeMs,3_001);
  assert.equal(healthy.ageMs,500);
  assert.equal(buildChartSourceReceipt({...receipt,replaying:true}).state, "replay");
});
