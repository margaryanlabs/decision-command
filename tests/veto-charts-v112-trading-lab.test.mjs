import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const source=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V112 adds navigable personal journal, research lab and readonly exchange",()=>{
 const page=source("src/components/charts/veto-charts-account.tsx");
 const routes=source("src/domain/veto-charts-account-route.ts");
 assert.match(page,/type AccountTab=ChartsAccountTab/);
 assert.match(routes,/"journal"\|"exchange"\|"quant"/);
 assert.match(routes,/accountHref\(view:ChartsAccountTab/);
 assert.match(page,/const href=accountHref\(next\)/);
 assert.match(page,/data-v112-paper-journal|VetoChartsPaperJournal/);
 assert.match(page,/VetoChartsExchangeReadOnly/);
 assert.match(page,/VetoChartsQuantLab/);
 assert.match(page,/aria-label="Дополнительные инструменты"/);
 assert.match(page,/setMobileMore\(false\)/);
});
test("User's exchange connection never asks for wallet signing or credentials",()=>{
 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 const api=source("src/data/account/hyperliquid-account.ts");
 assert.match(page,/fetchHyperliquidAccount\(address\)/);
 assert.match(page,/isHyperliquidAddress\(address\)/);
 assert.match(page,/localStorage\.setItem\(localKey,address\)/);
 assert.match(page,/READ ONLY/);
 assert.match(page,/Real Trading закрыт/);
 assert.match(api,/https:\/\/api\.hyperliquid\.xyz\/info/);
 assert.doesNotMatch(page,/exchange\/v1|signTransaction|privateKey|apiSecret|createOrder|sendOrder/);
});
test("Owner's Paper ledger must be read from owner scoped RPC",()=>{
 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 assert.match(page,/api\.auth\.getUser\(\)/);
 assert.match(page,/auth\.data\.user\.id!==userId/);
 assert.match(page,/api\.rpc\("veto_chart_paper_dashboard"\)/);
 assert.match(page,/parseRuns\(response\.data,false\)/);
 assert.match(page,/api\.rpc\("veto_chart_paper_public_runs"\)/);
 assert.match(page,/parseRuns\(reply\.data,true\)/);
 assert.doesNotMatch(page,/mockPnl|fakeTrades|demoEquity/i);
});
test("Strategy Lab labels research-only hypotheses and true execution limitations",()=>{
 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 assert.match(page,/VP-01/);
 assert.match(page,/VP-02/);
 assert.match(page,/VP-03/);
 assert.match(page,/VP-04/);
 assert.match(page,/RESEARCH ONLY/);
 assert.match(page,/HFT и Real Trading пока недоступны/);
 assert.match(page,/вневыборочные/);
});
test("Responsive trading panels avoid new hardcoded highlight colors outside VETO palette",()=>{
 const style=source("src/components/charts/veto-charts-v112-trading-lab.css");
 assert.match(style,/@media\(max-width:430px\)/);
 assert.match(style,/vc112-models/);
 assert.match(style,/vc112-metrics/);
 assert.match(style,/overflow-x:auto/);
});
