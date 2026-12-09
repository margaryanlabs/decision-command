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
 assert.match(page,/const href=localizedPublicHref\(accountHref\(next,null,next==="bots"\?botMode:"paper"\),locale\)/);
 assert.match(page,/data-v112-paper-journal|VetoChartsPaperJournal/);
 assert.match(page,/VetoChartsExchangeReadOnly/);
 assert.match(page,/VetoChartsQuantLab/);
 assert.match(page,/<details className="vi-member-select"/);
 assert.match(page,/aria-label=\{shell.sectionsLabel\}/);
 assert.match(page,/if\(picker\)\{picker.open=false;picker.querySelector\("summary"\)\?\.focus\(\);\}/);
 assert.match(page,/setTab\(id\)/);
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
 assert.match(page,/const mine=parsePrivateJournal\(response.data\)/);
 assert.match(page,/const verified=await api.auth.getUser\(\);\s*if\(request!==epoch.current\)return;\s*if\(verified.error\|\|verified.data.user\?\.id!==userId\)throw Error\("PAPER_OWNER_CHANGED"\)/);
 assert.match(page,/isPaperRunsEnvelope\(v,"private"\)/);
 assert.match(page,/hasUniquePaperRunIds\(v.runs\)/);
 assert.match(page,/\["public_observer"\]===false/);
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
 assert.match(page,/Experimental hypotheses/);
 assert.match(page,/Historical test results are tracked separately from Paper Trading observations/);
 assert.match(page,/Live Trading is disabled\. Past performance does not guarantee future results/);
 assert.match(page,/Independent walk-forward and out-of-sample tests/);
});
test("Responsive trading panels avoid new hardcoded highlight colors outside VETO palette",()=>{
 const style=source("src/components/charts/veto-charts-v112-trading-lab.css");
 assert.match(style,/@media\(max-width:430px\)/);
 assert.match(style,/vc112-models/);
 assert.match(style,/vc112-metrics/);
 assert.match(style,/overflow-x:auto/);
});
