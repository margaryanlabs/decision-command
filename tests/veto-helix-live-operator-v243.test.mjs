import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {matchesHelixOperatorRun,formatHelixOperatorLimit} from "../src/domain/veto-helix-operator-v243.ts";
const read=path=>readFileSync(path,"utf8");
const operator=read("src/components/charts/veto-helix-operator-v243.tsx");
const css=read("src/components/charts/veto-helix-operator-v243.css");
const bots=read("src/components/charts/veto-live-bot-controls.tsx");
const workspace=read("src/components/charts/veto-execution-workspace.tsx");
const route=read("src/routes/helix-private.tsx");
const paper=read("src/components/charts/veto-helix-risk-mandate.tsx");
const api=read("src/routes/api.charts-live.ts");

test("HELIX live run cannot be shown under another account, venue market or strategy",()=>{
 const valid={accountId:"account-A",market:"futures",strategy:"HELIX"};
 assert.equal(matchesHelixOperatorRun(valid,"account-A","futures"),true);
 assert.equal(matchesHelixOperatorRun(valid,"account-B","futures"),false);
 assert.equal(matchesHelixOperatorRun(valid,"account-A","spot"),false);
 assert.equal(matchesHelixOperatorRun({...valid,strategy:"VELOCITY"},"account-A","futures"),false);
 assert.equal(matchesHelixOperatorRun({...valid,accountId:""},"","futures"),false);
 assert.equal(matchesHelixOperatorRun(null,"account-A","futures"),false);
});

test("Recorded risk limits use exact valid USDT amounts; no scientific/fake values",()=>{
 assert.equal(formatHelixOperatorLimit("1000"),"1,000 USDT");
 assert.equal(formatHelixOperatorLimit("42.125"),"42.125 USDT");
 for(const value of ["NaN","Infinity","1e10","$999","-50","1.234567891","999999999999","","1,20",null,undefined,42])
   assert.equal(formatHelixOperatorLimit(value),"—");
});

test("A single existing owner session and server live API remain sole account sources",()=>{
 assert.match(bots,/const current=runs\.find\(r=>r\.accountId===accountId&&r\.market===market\)/);
 assert.match(bots,/const activeAccount=accounts\.find\(a=>a\.id===accountId\)/);
 assert.match(bots,/<VetoHelixOperatorPassport/);
 assert.match(bots,/recordAvailable=\{load==="ready"\}/);
 assert.match(bots,/run=\{current\?\.strategy==="HELIX"\?current:null\}/);
 assert.match(operator,/matchesHelixOperatorRun\(run,account\.id,market\)/);
 assert.match(bots,/fetch\("\/api\/charts-live"\+query/);
 assert.match(bots,/expectedOwner&&session\.user\.id!==expectedOwner/);
 assert.match(api,/verifyVetoChartsUser/);
 assert.doesNotMatch(operator,/fetch\(|api\(|localStorage|POST|bot-start|execute-mainnet-pilot/);
});

test("Both Spot and Futures operator workflows keep the existing real controls",()=>{
 for(const marker of [
   'void act("bot-configure"', 'void act("verify-bot-trade-permission")',
   'void act("bot-pause")', 'void act("bot-stop")',
   'void act("bot-emergency",{},true)', 'void act("bot-start",{consent:true,releaseId})',
   'eligible.some(x=>x.id===releaseId)',
 ]) {if(marker!=="onConflict")assert.ok(bots.includes(marker),"Missing protected action: "+marker);}
 assert.match(bots,/market==="futures"&&<FuturesPosition/);
 assert.ok(bots.includes("if (!session?.access_token"));
 assert.match(bots,/enabled=\{host\[market\]\}/);
 // Emergency actions must remain accessible even when the mandate form is folded.
 assert.ok(bots.indexOf('</details>:editor}')<bots.indexOf('void act("bot-emergency",{},true)'));
 assert.match(bots,/\{helix\?<details className="vhx-live-mandate-editor"/);
 assert.match(bots,/:editor\}/);
});

test("HELIX Risk page opens the real operator mandate, Paper remains separate",()=>{
 assert.match(route,/view === "risk" && \(live \? <VetoLiveBotControls ru=\{ru\} helix focusRisk\/> : <RiskMandate ru=\{ru\}\/>\)/);
 assert.match(bots,/const \[mandateExpanded,setMandateExpanded\]=useState\(focusRisk\|\|!run\)/);
 assert.match(bots,/open=\{mandateExpanded\}/);
 assert.match(bots,/onToggle=\{event=>setMandateExpanded\(event.currentTarget.open\)\}/);
 assert.match(bots,/focusRisk=\{focusRisk\}/);
 assert.match(paper,/data-helix-risk-preview/);
 assert.match(paper,/vc_helix_paper_risk_drafts/);
 assert.doesNotMatch(operator,/vc_helix_paper_risk_drafts/);
 assert.match(route,/view = "overview", mode = "live"/);
 assert.match(route,/<HelixMembershipProvider>/);
});

test("Exchange Command onboarding preserves original connected provider Hub",()=>{
 assert.match(workspace,/<VetoHelixExchangeGuide ru=\{ru\}\/>/);
 assert.match(workspace,/<SharedExchangeHub ru=\{ru\}/);
 assert.match(workspace,/const HelixMarketTerminal = lazy/);
 assert.match(workspace,/<VetoLiveBotControls ru=\{ru\} helix=\{helix\}\/>/);
 assert.match(workspace,/<VetoManagedFuturesLedger ru=\{ru\} helix=\{helix\}\/>/);
 assert.match(operator,/data-helix-exchange-guide/);
 assert.match(operator,/These are onboarding steps, not current account status/);
 assert.match(operator,/Stopping a bot does not close existing positions/);
});

test("Premium styles are scoped, compact and mobile-accessible",()=>{
 assert.match(css,/\[data-veto-helix-workspace\]/);
 for(const selector of [".vhx-operator-passport",".vhx-exchange-guide",".vhx-live-mandate-editor",
   ".vhx-operator-identity",".vhx-operator-limits"]) assert.ok(css.includes(selector),selector);
 for(const width of ["1000px","650px","360px"])assert.ok(css.includes(width));
 assert.match(css,/focus-visible/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
});
