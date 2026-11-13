import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=file("src/components/charts/veto-charts-experience.tsx");
const overview=file("src/components/charts/veto-charts-v167-market-overview.tsx");
const css=file("src/components/charts/veto-charts-v167-market-overview.css");

test("Binance and HIP-3 keep a permanent technical overview below the chart, without requiring bottom dock",()=>{
 assert.match(page, /!focus && researchOnlySelected && <VetoChartsVenueOverview/);
 assert.match(page,/context=\{context\} capabilities=\{marketCapabilities\}/);
 assert.match(overview,/data-v167-market-overview/);
 assert.match(overview,/id="vc167-market-overview"/);
 const workArea=page.indexOf('<section className="v10-work-area">');
 const overviewAt=page.indexOf('<VetoChartsVenueOverview');
 const sourcesAt=page.indexOf('<details className="vc166-sources"');
 const researchAt=page.indexOf('<VetoChartsVenueResearch');
 assert.ok(workArea>=0&&overviewAt>workArea);
 assert.ok(sourcesAt>overviewAt);
 assert.ok(researchAt>sourcesAt);
 assert.doesNotMatch(page,/\{researchOnlySelected && <div className="v10-integrity-banner"/);
 assert.match(page,/import "\.\/veto-charts-v167-market-overview\.css"/);
});

test("verified levels cannot cross venue, ticker, interval, timestamp or state",()=>{
 assert.match(overview,/capabilities\.technical&&result\.status==="READY"/);
 assert.match(overview,/o\.symbol===symbol&&o\.interval===interval&&o\.source===capabilities\.candleSource/);
 assert.match(overview,/o\.confirmedAt<=close&&o\.anchors\.every\(a=>a\.confirmedAt<=close\)/);
 assert.match(overview,/o\.state==="ACTIVE"\|\|o\.state==="CONFIRMED"/);
 assert.match(page,/o\.source===marketCapabilities\.candleSource&&/);
 assert.match(page,/if\(!object\|\|!marketCapabilities\.technical\)return;/);
 assert.match(overview,/ready&&close!==null/);
});

test("market overview shows verified close, regime, RSI ATR and labels unverified data honestly",()=>{
 for(const term of ["result.lastCloseTime","result.latestPrice","result.lastChangePct",
   "result.direction","result.rows.length","result.atr14","result.rsi14",
   "confirmedAt","chartObjectLabel","formatVetoPrice"])
   assert.ok(overview.includes(term),term);
 assert.match(overview,/Закрытая свеча|Последняя закрытая свеча/);
 assert.match(overview,/не торговый сигнал/);
 assert.match(overview,/Paper Bot/);
 assert.match(overview,/без будущих данных/);
 assert.match(overview,/не создаём их искусственно/);
});

test("research CTA and evidence links act on selected venue, no fake Paper or Decision authorization",()=>{
 assert.match(overview,/onOpen\("scenarios"\)/);
 assert.match(overview,/onOpen\("ask"\)/);
 assert.match(overview,/onOpen\("memory"\)/);
 assert.match(overview,/onInspect\(o\.id\)/);
 assert.match(page,/scrollToVenueResearch\(\)/);
 assert.match(page,/inspect\(id,true,false\)/);
 assert.doesNotMatch(overview,/(?:from|fetch\(|\.rpc\()\s*["'].*supabase/i);
});

test("overview preserves black white red restrained palette on mobile and white theme",()=>{
 assert.match(css,/background:#09090a/);
 assert.match(css,/color:#f5f5f5/);
 assert.match(css,/background:#fff/);
 assert.match(css,/@media\(max-width:900px\)/);
 assert.doesNotMatch(css,/\b(?:purple|burgundy|violet|wine)\b/i);
});
