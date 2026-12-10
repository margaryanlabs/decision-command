import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

import {RENAISSANCE_WORKSPACES} from "../src/domain/veto-charts-workspaces.ts";
import {chartLinkForMarketContext} from "../src/domain/veto-charts-v74-market-links.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const account=read("src/components/charts/veto-charts-account.tsx");
const command=read("src/components/charts/veto-charts-member-command.tsx");
const css=read("src/components/charts/veto-platform.css");
const pulse=read("src/components/charts/veto-charts-paper-pulse.tsx");

test("authenticated overview is a member command, not the old promotional hero",()=>{
 assert.match(account,/import \{VetoChartsMemberCommand\}/);
 assert.match(account,/<VetoChartsMemberCommand/);
 assert.doesNotMatch(account,/VetoChartsV187ProductWorkspace/);
 assert.match(command,/data-veto-member-command/);
 assert.doesNotMatch(command,/Не больше сигналов|Больше ясности|Less signal noise/);
 assert.match(command,/className="ve-welcome-label">VETO Today ·/);
 assert.match(command,/data-renaissance-today-links/);
});

test("overview, portfolio and risk share the same verified private Paper widget",()=>{
 assert.match(account,/tab==="overview"\?[\s\S]+<VetoChartsMemberCommand[\s\S]+<VetoChartsPaperPulse/);
 assert.match(account,/tab==="portfolio"\?[\s\S]+<VetoChartsPaperPulse[\s\S]+portfolio onOpenBots/);
 assert.match(account,/tab==="risk"\?[\s\S]+<VetoChartsPaperPulse[\s\S]+risk onOpenBots/);
 assert.equal((account.match(/<VetoChartsPaperPulse\b/g)??[]).length,3);
 assert.match(account,/key=\{member\.user\.id\} userId=\{member\.user\.id\}/);
 assert.match(pulse,/client\.rpc\("veto_chart_paper_dashboard"\)/);
 assert.match(pulse,/second\.data\.user\?\.id!==userId/);
 assert.match(pulse,/историческая оценка/);
});

test("account shows verified status and preserves exact chart routing",()=>{
 assert.match(account,/displayName=\{member\?\.displayName\?\?telegram\?\.displayName\?\?""\}/);
 assert.match(account,/plan=\{member\?\.membershipVerified\?member\.plan:null\}/);
 assert.match(account,/activeUntil=\{member\?\.activeUntil/);
 assert.doesNotMatch(command,/user\.email|telegramId|Execution disabled/);
 assert.match(command,/Welcome back/);
 assert.match(command,/src="\/veto-mark\.svg"/);
 assert.doesNotMatch(command,/Math\.random|fetch\(|\.rpc\(|mockPnl/i);
 assert.match(command,/chartLinkForMarketContext\(lastSymbol, null\)/);
 assert.match(command,/chartLinkForMarketContext\(lastSymbol, lastInterval\)/);
 assert.equal(RENAISSANCE_WORKSPACES.terminal,"/veto-charts");
 assert.match(command,/href=\{href\(exactHref \?\? marketHref \?\? RENAISSANCE_WORKSPACES\.terminal\)\}/);
 assert.equal(chartLinkForMarketContext("BTC","4h"),"/veto-charts?market=BTC&interval=4h");
 assert.equal(chartLinkForMarketContext("BTC",null),"/veto-charts?market=BTC");
 assert.equal(chartLinkForMarketContext("BTC","invalid"),null);
 assert.equal(chartLinkForMarketContext("BTC&mode=live","4h"),null);
});

test("mobile workspace uses a single touch-safe section selector",()=>{
 assert.match(account,/className="vi-member-select"/);
 assert.match(account,/<details className="vi-member-select"/);
 assert.match(account,/event.key==="Escape"/);
 assert.match(account,/aria-current=\{id===tab\?/);
 assert.match(account,/workspaceSections\.map/);
 assert.doesNotMatch(account,/vc112-mobile-more|vc111-mobile-nav/);
 assert.match(css,/\.vi-member-select summary/);
 assert.match(css,/min-height: 44px/);
 assert.match(css,/:focus-visible/);
});
