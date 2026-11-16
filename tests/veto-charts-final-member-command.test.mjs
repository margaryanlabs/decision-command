import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const account=read("src/components/charts/veto-charts-account.tsx");
const command=read("src/components/charts/veto-charts-member-command.tsx");
const css=read("src/components/charts/veto-charts-member-command.css");
const pulse=read("src/components/charts/veto-charts-paper-pulse.tsx");

test("authenticated overview is a member command, not the old promotional hero",()=>{
 assert.match(account,/import \{VetoChartsMemberCommand\}/);
 assert.match(account,/<VetoChartsMemberCommand/);
 assert.doesNotMatch(account,/VetoChartsV187ProductWorkspace/);
 assert.match(command,/data-veto-member-command/);
 assert.doesNotMatch(command,/Не больше сигналов|Больше ясности|Less signal noise/);
 assert.match(command,/Мой рабочий штаб/);
});

test("server Paper pulse is visible before optional legacy details and mounted once",()=>{
 const head=account.indexOf("<VetoChartsMemberCommand");
 const pulseIndex=account.indexOf("<VetoChartsPaperPulse");
 const legacy=account.indexOf('<details className="v187-account-details"');
 assert.ok(head>=0&&pulseIndex>head&&legacy>pulseIndex);
 assert.equal((account.match(/<VetoChartsPaperPulse\b/g)??[]).length,1);
 assert.match(account,/key=\{member\.user\.id\} userId=\{member\.user\.id\}/);
 assert.match(pulse,/client\.rpc\("veto_chart_paper_dashboard"\)/);
 assert.match(pulse,/second\.data\.user\?\.id!==userId/);
 assert.match(pulse,/Нет свежего heartbeat/);
 assert.match(pulse,/историческая оценка/);
});

test("account headline uses actual member data and never fabricates trade metrics",()=>{
 assert.match(account,/email=\{member\?\.user\.email\?\?null\}/);
 assert.match(account,/plan=\{member\?\.plan\?\?"FREE"\}/);
 assert.match(account,/favoriteCount=\{favoriteItems\.length\}/);
 assert.match(command,/ДОСТУП ПО ПРОФИЛЮ/);
 assert.match(command,/Не выдаём доступ за подключение/);
 assert.match(command,/Реальная торговля закрыта/);
 assert.doesNotMatch(command,/Math\.random|fetch\(|\.rpc\(|\bprofit\b|mockPnl/i);
 assert.match(command,/chartLinkForSavedMarket\(lastSymbol\)/);
});

test("member command responsive UI uses one compact design and accessible targets",()=>{
 assert.match(css,/--vc-final-red:#681A2B/);
 assert.match(css,/@media\(max-width:760px\)/);
 assert.match(css,/@media\(max-width:400px\)/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/min-height:46px/);
 assert.match(css,/:focus-visible/);
 assert.doesNotMatch(css,/\.v10-chart\s*\{/);
});
