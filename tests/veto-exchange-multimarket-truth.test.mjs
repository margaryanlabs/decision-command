import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ASSET_CATALOG } from "../src/domain/asset-catalog.ts";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const hub = read("src/components/charts/veto-charts-live-trading-lab.tsx");
const service = read("src/lib/veto-charts-live-execution.server.ts");
const policy = read("src/domain/veto-charts-live-policy.ts");
const routes = read("src/routes/api.charts-live.ts");
const perps = read("src/lib/veto-charts-perpetual-orders.server.ts");

test("Exchange Hub distinguishes testnet adapters from account and order permission", () => {
  const directory = hub.match(/const CATALOG:CatalogEntry\[\]=\[([\s\S]*?)\];/);
  assert.ok(directory, "Venue directory must remain a reviewable list");
  const ready = [...directory[1].matchAll(/id:"([a-z]+)"[^\n]*ready:true/g)].map(m => m[1]);
  assert.deepEqual(ready, ["binance", "bybit", "okx"]);
  for (const name of ["kraken", "coinbase", "kucoin", "gate", "bitget", "mexc"])
    assert.match(directory[1], new RegExp('id:"' + name + '"[^\\n]*ready:false'));
  assert.match(hub, /mainnetStatus=listState!=="ready"\?"UNVERIFIED"/);
  assert.match(hub, /pilotAccount\?"PILOT":pilotEnabled\?"GATED":"OFF"/);
  assert.match(hub, /data-veto-exchange-capabilities/);
  assert.match(hub, /Mainnet execution depends on server, account, market and per-order authorization/);
  assert.doesNotMatch(hub, /all live-money trading source-disabled|Real-money execution is disabled/);
});

test("Live trading does not derive authorization from a brochure or a catalog", () => {
  assert.match(policy, /VETO_CHARTS_REAL_TRADING_ENABLED/);
  assert.match(policy, /VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED/);
  assert.match(service, /vc_live_exchange_accounts/);
  assert.match(service, /credential_fingerprint/);
  assert.match(service, /vc_live_take_futures_protection/);
  assert.match(routes, /connect-mainnet-readonly/);
  assert.match(routes, /connect-binance-futures-trade/);
  assert.match(routes, /enroll-spot-automation/);
  assert.match(perps, /account\.venue==="binance"/);
  assert.match(perps, /account\.venue==="bybit"/);
  assert.match(perps, /clOrdId:order\.clientId/);
});

test("Stocks, index, gold and FX classifications do not claim licensed live execution", () => {
  const bySymbol = Object.fromEntries(ASSET_CATALOG.map(item => [item.symbol, item]));
  for (const symbol of ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META"])
    assert.equal(bySymbol[symbol]?.coverage, "MODULE_READY");
  assert.equal(bySymbol.XAU?.coverage, "MODULE_READY");
  assert.equal(bySymbol.NDX?.coverage, "MODULE_READY");
  for (const symbol of ["EURUSD", "GBPUSD", "USDJPY", "SPX", "XAG", "WTI"])
    assert.equal(bySymbol[symbol]?.coverage, "CONTEXT_ONLY");
  for (const symbol of ["AAPL", "XAU", "EURUSD"])
    assert.notEqual(bySymbol[symbol]?.coverage, "LIVE_DECISION");
  assert.match(hub, /Stocks \/ Gold \/ FX/);
  assert.match(hub, /not presented as connected brokers or executable live orders/);
});
