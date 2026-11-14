import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const desk=readFileSync("src/components/charts/veto-charts-v169-research-desk.tsx","utf8");
const check=readFileSync("src/components/charts/veto-charts-v172-server-crosscheck.tsx","utf8");
const style=readFileSync("src/components/charts/veto-charts-v172-server-crosscheck.css","utf8");

test("V172 crosscheck lazily mounts only on fresh Hyperliquid native research",()=>{
 assert.match(desk,/const VetoV172ServerCrosscheck=lazy\(/);
 assert.match(desk,/state\.receipt\?\.status==="READY"&&!stale&&/);
 assert.match(desk,/market\?\.venue==="Hyperliquid"/);
 assert.match(desk,/symbol==="BTC"\|\|symbol==="ETH"/);
 assert.match(desk,/<VetoV172ServerCrosscheck key=\{symbol\}/);
 assert.match(desk,/instrumentId=\{"HYPERLIQUID:PERP:"\+symbol\}/);
});

test("server readout explicitly requires a user click and a Charts auth token",()=>{
 assert.match(check,/const \[state,setState\]=useState<State>\(empty\)/);
 assert.match(check,/onClick=\{\(\)=>void check\(\)\}/);
 assert.match(check,/vetoChartsSupabase\(\)/);
 assert.match(check,/client\.auth\.getSession\(\)/);
 assert.match(check,/fetch\("\/api\/charts-research",\{/);
 assert.match(check,/method:"POST"/);
 assert.match(check,/credentials:"same-origin"/);
 assert.match(check,/"Authorization":"Bearer "\+data\.session\.access_token/);
 assert.match(check,/body:JSON\.stringify\(\{instrumentId\}\)/);
 assert.doesNotMatch(check,/\b(?:createPayment|sendOrder|placeOrder|paper_control|veto_chart_paper_control)\b/);
});

test("crosscheck fails closed on forged server decisions or PnL",()=>{
 for(const s of ["VETO_CHARTS_SERVER_RESEARCH_READOUT_V172",
   "SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED","view.authorizesPaperOrder===false",
   "view.authorizesLiveOrder===false","view.persistedToOwnerLedger===false",
   "view.linkedPaperRunId===null","view.attributablePaperPnlUsd===null"]){
  assert.ok(check.includes(s),s);
 }
 assert.match(check,/no attributable PnL/i);
 assert.match(check,/not a persisted decision/);
});

test("V172 styling stays black, isolated, accessible, mobile-sized",()=>{
 assert.match(style,/\.v172-source-check\{/);
 assert.match(style,/background:#0b0d0e/);
 assert.match(style,/min-height:44px/);
 assert.match(style,/:focus-visible/);
 assert.doesNotMatch(style,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
 assert.doesNotMatch(style,/#(?:7f3ff|9333ea|8b5cf6|a855f7)/i);
});
