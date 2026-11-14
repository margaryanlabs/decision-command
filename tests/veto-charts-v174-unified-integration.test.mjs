import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {dirname,resolve} from "node:path";

const load=p=>readFileSync(p,"utf8");
const terminal=load("src/components/charts/veto-charts-experience.tsx");
const paper=load("src/components/charts/veto-charts-v140-paper-chain.tsx");
const account=load("src/components/charts/veto-charts-account.tsx");
const route=load("src/routes/api.charts-research.ts");
const server=load("src/lib/veto-charts-v172-research.server.ts");
const sources=load("src/data/market/market-intelligence.ts");

test("PR #805 candle integrity and PR #806 read-only desk coexist in one terminal",()=>{
 assert.match(terminal,/VetoV169ResearchDesk = lazy\(/);
 assert.match(terminal,/import\("\.\/veto-charts-v169-research-desk"\)/);
 assert.equal((terminal.match(/<VetoV169ResearchDesk\b/g)||[]).length,2);
 assert.match(terminal,/view\.mode!=="clean" && !researchOnlySelected && !replaying/);
 assert.match(terminal,/!focus && researchOnlySelected && !replaying/);
 assert.match(terminal,/selectedVerifiedMarket\?\.venue==="Binance"/);
 assert.match(terminal,/historicalViewport=\{context\.visibleWindow\?\.lastCloseTime/);
 assert.match(terminal,/vc166-sources/);
 assert.match(terminal,/marketRead\.changePct/);
 assert.match(terminal,/свеча/);
 assert.match(sources,/fetchCandles/);
});

test("owner-only Paper study does not attach to anonymous public observations",()=>{
 assert.match(paper,/const VetoV171LocalLinkAudit=lazy\(/);
 assert.equal((paper.match(/<VetoV171LocalLinkAudit\b/g)||[]).length,1);
 assert.match(paper,/!publicObserver&&ownerId&&<Suspense/);
 assert.match(paper,/key=\{runId\+":"\+ownerId\+":"\+authRevision\}/);
 const comparison=load("src/components/charts/veto-charts-v171-paper-evidence-compare.tsx");
 assert.match(comparison,/UNLINKED|unlinked/);
 assert.doesNotMatch(comparison,/\bplaceOrder\b|\bsubmitOrder\b|\bexecuteTrade\b/);
});

test("restricted account and owner server research are preserved as separate surfaces",()=>{
 assert.match(account,/data-v172-workspace="focused"/);
 assert.doesNotMatch(account,/VetoChartsFounderWelcome|VetoChartsAccessJourney/);
 assert.match(account,/tab==="membership"/);
 assert.match(route,/verifyVetoChartsUser\(request\)/);
 assert.match(route,/RESEARCH_NOT_ENABLED/);
 assert.match(route,/Cache-Control/);
 assert.match(server,/VETO_CHARTS_V172_RESEARCH_READ_ENABLED/);
 assert.match(server,/!=="true"/);
 assert.match(server,/HYPERLIQUID|Hyperliquid/);
 assert.doesNotMatch(server,/\b(?:placeOrder|createPayment|insertPayment)\s*\(/);
});

test("V174 outcomes remain price-path research, never fabricated Paper or PnL",()=>{
 const source=load("src/domain/veto-charts-v174-post-decision-path.ts");
 assert.match(source,/UNVERIFIED_CLIENT_SUPPLIED_CONTINUATION/);
 assert.match(source,/independentEdgeValidated:false/);
 assert.match(source,/authorizesLiveOrder:false/);
 assert.match(source,/realizedPnlUsd:null/);
 assert.match(source,/verifyV170ResearchReceipt\(rawReceipt\)/);
});

test("all imported private research code resolves inside this integration tree",()=>{
 const paths=[
  "src/components/charts/veto-charts-v168-strategy-research.tsx",
  "src/components/charts/veto-charts-v169-research-desk.tsx",
  "src/components/charts/veto-charts-v171-paper-evidence-compare.tsx",
  "src/components/charts/veto-charts-v172-server-crosscheck.tsx",
  "src/domain/veto-charts-v168-strategy-research.ts",
  "src/domain/veto-charts-v169-research-source.ts",
  "src/domain/veto-charts-v170-research-evidence.ts",
  "src/domain/veto-charts-v171-research-paper-audit.ts",
  "src/domain/veto-charts-v172-server-research.ts",
  "src/domain/veto-charts-v174-post-decision-path.ts",
  "src/lib/veto-charts-v172-research.server.ts",
  "src/lib/veto-charts-v173-proof.server.ts",
  "src/routes/api.charts-research.ts",
 ];
 let imports=0;
 for(const path of paths){
  const code=load(path);
  const parser=/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["']([^"']+)["']/g;
  for(const [,specifier] of code.matchAll(parser)){
   if(!specifier.startsWith(".")&&!specifier.startsWith("@/"))continue;
   const target=specifier.startsWith("@/")
     ?resolve("src",specifier.slice(2))
     :resolve(dirname(path),specifier);
   // A .server suffix is part of the name, not a built file extension.
   // Node path.extname("auth.server") would incorrectly skip auth.server.ts.
   const candidates=/\.(?:ts|tsx|css|mjs|js|json)$/.test(target)
     ?[target]
     :[target,target+".ts",target+".tsx",target+".css",
       target+".mjs",target+".js",resolve(target,"index.ts"),resolve(target,"index.tsx")];
   imports++;
   assert.ok(candidates.some(existsSync),path+" unresolved import "+specifier);
  }
 }
 assert.ok(imports>=20);
});
