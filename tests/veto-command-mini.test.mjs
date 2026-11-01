import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { commandAdmissionEdge, commandRiskMeasures, commandSourceQuote } from "../src/domain/command-live-projection.ts";
import { classifyOpportunity } from "../src/domain/live-opportunity-radar.ts";
import { sizeCommandManualTrade } from "../src/domain/command-trade-workbench.ts";
import { buildCommandCandleResearch,validateResearchCandles } from "../src/domain/command-candle-research.ts";
import { compactEyeSurface, eyeGeometry, pinchEyeZoom } from "../src/components/world/veto-earth-layout.ts";
import { AUTO_CHART_MS,AUTO_CHART_SYMBOLS,AUTO_CHART_INTERVALS,verifyAutoChartBars,analyzeAutoChart } from "../src/domain/veto-auto-chart-analysis.ts";
import { explainVetoChart } from "../src/domain/veto-chart-explainer.ts";
import { selectChartReplayCutoff } from "../src/domain/veto-chart-replay.ts";
import { chartCandleIndexAt } from "../src/domain/veto-chart-hit-test.ts";
import { isExpectedHyperliquidCandle } from "../src/domain/veto-chart-source-identity.ts";
import { createVetoCandleEvidenceCsv } from "../src/domain/veto-chart-evidence-export.ts";
import { freshVetoChartAiHandoff } from "../src/domain/veto-chart-ai-handoff.ts";
import { isChartEvidenceQuestion } from "../src/domain/veto-chart-ai-intent.ts";
import { isMiniKeyboardOccluding } from "../src/domain/command-mini-viewport.ts";
import { projectEngineReadOnly,explainEngineReadOnly,freshEnginePacket,selectFreshEnginePublication } from "../src/domain/veto-engine-readonly.ts";
import { selectHomeMarketEvidence,validHomeMarketEvidence } from "../src/domain/veto-home-market-evidence.ts";
import { routeVetoAiQuestion } from "../src/domain/veto-ai-route.ts";
import { answerWorldQuestion } from "../src/domain/veto-world-explainer.ts";

import {
  commandFeatureEnabled, TELEGRAM_NAV_TABS, WEB_NAV_TABS,
  isSourceCurrent,
  presentCommandDecision,
} from "../src/domain/command-mini-policy.ts";

const view = readFileSync(new URL("../src/components/mini/veto-command-mini.tsx", import.meta.url), "utf8");
const live = readFileSync(new URL("../src/components/mini/veto-command-live.tsx", import.meta.url), "utf8");
const workbench = readFileSync(new URL("../src/components/mini/veto-trade-workbench.tsx", import.meta.url), "utf8");
const researchUI = readFileSync(new URL("../src/components/mini/veto-candle-plan.tsx", import.meta.url), "utf8");
const researchServer = readFileSync(new URL("../src/components/mini/command-candle.functions.ts", import.meta.url), "utf8");
const autoChartUI=readFileSync(new URL("../src/components/mini/veto-auto-chart.tsx",import.meta.url),"utf8");
const pocketLiveUI=readFileSync(new URL("../src/components/mini/veto-pocket-live.tsx",import.meta.url),"utf8");
const sourceAi=readFileSync(new URL("../src/components/mini/veto-source-ai.tsx",import.meta.url),"utf8");
const miniBoundary=readFileSync(new URL("../src/components/mini/veto-mini-boundary.tsx",import.meta.url),"utf8");
const autoChartServer=readFileSync(new URL("../src/components/mini/veto-auto-chart.functions.ts",import.meta.url),"utf8");
const evidence = readFileSync(new URL("../src/components/mini/veto-live-evidence.tsx", import.meta.url), "utf8");
const liveCss = readFileSync(new URL("../src/components/mini/veto-command-live.css", import.meta.url), "utf8");
const pulse = readFileSync(new URL("../src/components/mini/veto-source-pulse.tsx", import.meta.url), "utf8");
const telegramRoute = readFileSync(new URL("../src/routes/command-mini.tsx", import.meta.url), "utf8");
const webRoute = readFileSync(new URL("../src/routes/command-web.tsx", import.meta.url), "utf8");
const visualCss = readFileSync(new URL("../src/components/mini/veto-visual-2026.css", import.meta.url), "utf8");
const researchNotebook=readFileSync(new URL("../src/components/mini/veto-research-notebook.tsx",import.meta.url),"utf8");
const researchNotebookCss=readFileSync(new URL("../src/components/mini/veto-research-notebook.css",import.meta.url),"utf8");
const paperScenarioLab=readFileSync(new URL("../src/components/mini/veto-paper-scenario-lab.tsx",import.meta.url),"utf8");
const paperScenarioLabCss=readFileSync(new URL("../src/components/mini/veto-paper-scenario-lab.css",import.meta.url),"utf8");
const responsiveCss = readFileSync(new URL("../src/components/mini/veto-mini-responsive.css", import.meta.url), "utf8");

test("Telegram is source/world-only: no crypto decisions, no trade plan, no paper or live trading", () => {
  assert.equal(commandFeatureEnabled("TELEGRAM", "PUBLIC_EYE"), true);
  assert.equal(commandFeatureEnabled("TELEGRAM", "SOURCE_AI"), true);
  for (const feature of ["CRYPTO_DECISIONS", "TRADE_PLAN", "PAPER_AGENT", "LIVE_ORDERS"]) {
    assert.equal(commandFeatureEnabled("TELEGRAM", feature), false);
  }
});
test("web offers original observed decisions but never grants order authority", () => {
  assert.equal(commandFeatureEnabled("WEB", "CRYPTO_DECISIONS"), true);
  assert.equal(commandFeatureEnabled("WEB", "TRADE_PLAN"), false);
  assert.equal(commandFeatureEnabled("WEB", "LIVE_ORDERS"), false);
});
test("stale or unknown decisions cannot be promoted to directional signals", () => {
  assert.equal(presentCommandDecision("ENTER_LONG", false), "UNAVAILABLE");
  assert.equal(presentCommandDecision("VETO", false), "UNAVAILABLE");
  assert.equal(presentCommandDecision("BUY", true), "UNAVAILABLE");
  assert.equal(presentCommandDecision("ENTER_SHORT", true), "ENTER_SHORT");
  assert.equal(isSourceCurrent(Date.now() - 500_000, 20_000, Date.now()), false);
  assert.equal(isSourceCurrent(Date.now() + 20_000, 20_000, Date.now()), false);
});
test("reuses original VETO Eye, original VETO grounded AI and decision read model", () => {
  assert.match(view, /import\("@\/components\/world\/veto-world-eye"\)/);
  assert.match(view, /import\("@\/components\/ai\/grounded-assistant"\)/);
  assert.match(live, /useDecisionRadar/);
  assert.match(live, /useDecisionPulse/);
  assert.match(sourceAi, /useWorldEvents/);
  assert.match(view, /commandFeatureEnabled\(surface, "CRYPTO_DECISIONS"\)/);
  assert.match(live, /presentCommandDecision/);
  assert.match(live, /classifyOpportunity\(s,now\)/);
  assert.doesNotMatch(view + live, /executeOrder|placeOrder|submitOrder|sendOrder|privateKey/);
  assert.match(telegramRoute, /surface="TELEGRAM"/);
  assert.match(webRoute, /surface="WEB"/);
  assert.match(view, /href="\/gods-eye"/);
  assert.match(view, /worldOnly=\{surface === "TELEGRAM"\}/);
  assert.match(view, /surface === "WEB"/);
});
test("Telegram SDK lifecycle never treats unsafe payload as authentication", () => {
  assert.doesNotMatch(telegramRoute, /\.initDataUnsafe\b/);
  assert.doesNotMatch(telegramRoute, /signInWithPassword|exchangeApiKey|tradeEnabled/);
});

test("live command uses observed canonical values and never invents entry/SL/TP levels", () => {
  assert.match(live, /currentDecision\(s,radar\.now\)/);
  assert.match(live, /decisionReason/);
  assert.match(live, /Entry \/ Stop Loss \/ Take Profit/);
  assert.match(live, /CommandMarketTrace symbol=\{symbol\}/);
  assert.match(live, /useDecisionPulse\(radar\.snapshots\)/);
  assert.doesNotMatch(live, /Math\.random\(|setInterval\(|\bplaceOrder\b|\bsubmitOrder\b/);
});
test("market atmosphere is decorative and respects reduced motion", () => {
  assert.match(live, /aria-hidden="true"/);
  assert.match(live, /DECORATIVE VISUAL/);
  assert.match(liveCss, /prefers-reduced-motion:reduce/);
  assert.match(liveCss, /data-motion="active"/);
  assert.match(view, /<VetoCommandLive/);
  assert.match(view, /initialQuestion: aiQuestion/);
  assert.match(view, /onAskAI=\{openAIFor\}/);
  assert.match(live, /onAI=\{\(\) => onAI\(focus\.symbol\)\}/);
  assert.match(view, /<VetoCommandDecisionFeed/);
  assert.match(live, /commandSourceQuote\(s,radar\.now\)/);
  assert.match(live, /<VetoLiveEvidence snapshot=/);
  assert.match(evidence, /commandRiskMeasures\(safety, riskTrusted\)/);
  assert.match(evidence, /commandAdmissionEdge\(snapshot\.descriptiveAdmission, isDecisionCurrent\)/);
  assert.match(live, /useLiveEntryAlerts\(snapshots,now,ru\)/);
  assert.match(live, /<VerifiedEntryAlerts snapshots=/);
  assert.match(view, /Suspense fallback/);
  assert.match(view, /lazy\(async/);
});


test("quotes remain visible independently of trade admission only with fresh source evidence", () => {
  const now=100_000;
  const fresh={ priceState:"LIVE",price:205.5,change24h:2.1,priceUpdatedAt:now-100 };
  assert.deepEqual(commandSourceQuote(fresh,now),{state:"LIVE",price:205.5,change24h:2.1,observedAt:now-100});
  for (const bad of [
    { ...fresh, priceState:"STALE" },
    { ...fresh, priceUpdatedAt:now-20_000 },
    { ...fresh, priceUpdatedAt:now+5_000 },
    { ...fresh, price:0 },
    { ...fresh, price:NaN },
  ]) assert.deepEqual(commandSourceQuote(bad,now),{state:"UNAVAILABLE",price:null,change24h:null,observedAt:null});
});
test("original risk gate never displays stale scores or out-of-range factors", () => {
  const row={liquidity_risk:45,volatility_risk:78,integrity_risk:101,crowding_risk:-1,venue_risk:NaN};
  assert.deepEqual(commandRiskMeasures(row,false),[]);
  assert.deepEqual(commandRiskMeasures(row,true).map(r=>r.key),["liquidity_risk","volatility_risk"]);
  assert.equal(commandAdmissionEdge({net_edge_bps:11,required_edge_bps:16},false),null);
  assert.deepEqual(commandAdmissionEdge({net_edge_bps:11,required_edge_bps:16},true),
    {netBps:11,requiredBps:16,surplusBps:-5});
  assert.equal(commandAdmissionEdge({net_edge_bps:null,required_edge_bps:16},true),null);
});


test("original source-pulse distinguishes live market from trading admission and original risk gate", () => {
  assert.match(live, /<VetoSourcePulse snapshots=\{radar.snapshots\}/);
  assert.match(live, /marketConnection=\{radar.markets.connection\}/);
  assert.match(live, /admissionStatus=\{radar.admission.status\}/);
  assert.match(live, /safetyStatus=\{radar.safety.status\}/);
  assert.match(pulse, /quotes>0\?"LIVE"/);
  assert.match(pulse, /Live quotes do not authorize a trade/);
  assert.doesNotMatch(pulse, /Math\.random\(|setInterval\(|fetch\(|placeOrder\(/);
});
test("the primary decision card shows independently verified prices, never a cached or synthetic number", () => {
  assert.match(live, /const quote = commandSourceQuote\(s,now\)/);
  assert.match(live, /quote\.state === "LIVE" \? price\(quote.price\) : "—"/);
  assert.match(live, /useState\(true\)/);
});


test("original authoritative gate rejects expired, conflicted, non-owned and cached entries", () => {
  const now = 1_000_000;
  const base = {
    symbol: "BTC", state:"ENTER_LONG", updatedAt: now - 500, isLive:true,
    hydrating:false, evidencePhase:"LIVE", priceState:"LIVE",
    decision: {
      conflict:false, evidenceId:"decision-proof-1", observedAt:now-500,
      expiresAt:now+10_000, source:"ADMISSION",
      admission:{action:"ENTER_LONG",symbol:"BTC"},
    },
  };
  assert.equal(classifyOpportunity(base,now),"ENTRY");
  for (const change of [
    { decision:{...base.decision,expiresAt:now-1} },
    { decision:{...base.decision,source:"MARKET_SAFETY"} },
    { decision:{...base.decision,conflict:true} },
    { decision:{...base.decision,evidenceId:null} },
    { decision:{...base.decision,admission:{action:"ENTER_SHORT",symbol:"BTC"}} },
    { decision:{...base.decision,admission:{action:"ENTER_LONG",symbol:"ETH"}} },
    { hydrating:true },
    { priceState:"STALE" },
    { updatedAt:now-61_000 },
  ]) assert.equal(classifyOpportunity({...base,...change},now),"OFFLINE");
});


test("manual risk workbench reuses original public Risk Desk and never constructs trades", () => {
  assert.match(workbench, /sizeCommandManualTrade/);
  assert.match(live, /<VetoTradeWorkbench snapshot=\{focus\} now=\{radar\.now\} ru=\{ru\}/);
  assert.match(workbench, /classifyOpportunity\(snapshot,now\)/);
  assert.match(workbench, /commandSourceQuote\(snapshot,now\)/);
  assert.match(workbench, /HYPOTHETICAL|hypothetical/);
  assert.doesNotMatch(workbench, /placeOrder|submitOrder|executeOrder|privateKey/);
});
test("manual position scenario uses original VETO accounting", () => {
  const x=sizeCommandManualTrade({
    symbol:"BTC",side:"LONG",entry:100,stop:95,target:110,
    equityUsd:1000,budgetPct:1,roundTripCostPct:0.2,leverageCap:3,
  });
  assert.ok(x);
  assert.equal(x.status,"HYPOTHETICAL_REVIEW");
  assert.ok(x.notionalUsd > 190 && x.notionalUsd < 193);
  assert.equal(x.limitedBy,"RISK_BUDGET");
  assert.ok(x.worstStopLossUsd > 0 && x.worstStopLossUsd <= x.budgetUsd + 0.01);
  assert.ok(x.netTargetGainUsd > x.worstStopLossUsd);
  assert.equal(x.budgetExceeded,false);
  assert.ok(x.rrAfterAssumedCosts > 1);
  const short=sizeCommandManualTrade({
    symbol:"ETH",side:"SHORT",entry:100,stop:105,target:90,
    equityUsd:1000,budgetPct:1,roundTripCostPct:0.2,leverageCap:1,
  });
  assert.ok(short);
  assert.equal(short.side,"SHORT");
  assert.ok(short.netTargetGainUsd > 0);
});
test("manual workbench rejects reversed stops, invalid fees and missing inputs", () => {
  const base={
    symbol:"BTC",side:"LONG",entry:100,stop:95,target:110,
    equityUsd:1000,budgetPct:1,roundTripCostPct:0.2,leverageCap:3,
  };
  for(const invalid of [
    {stop:101},{target:99},{side:"SHORT"},{equityUsd:0},
    {budgetPct:0},{budgetPct:50},{roundTripCostPct:NaN},
    {roundTripCostPct:-0.2},{roundTripCostPct:21},{leverageCap:125},
    {entry:NaN},{stop:Infinity},{target:1000000},{symbol:"UNKNOWN SYMBOL"},
  ]) assert.equal(sizeCommandManualTrade({...base,...invalid}),null);
});
test("leverage cap does not get mislabeled as risk-budget authorization", () => {
  const x=sizeCommandManualTrade({
    symbol:"BTC",side:"LONG",entry:100,stop:99.9,target:105,
    equityUsd:100,budgetPct:10,roundTripCostPct:0.1,leverageCap:1,
  });
  assert.ok(x);
  assert.equal(x.limitedBy,"LEVERAGE_CAP");
  assert.ok(x.notionalUsd <= 100);
  assert.ok(x.worstStopLossUsd <= x.budgetUsd);
});


function syntheticResearchCandles(now, count=52, interval=900000) {
  // Synthetic unit-test fixtures ONLY, not a real user-facing market source.
  const anchor=Math.floor((now-interval*2)/interval)*interval;
  return Array.from({length:count},(_,i)=>{
    const at=anchor-(count-1-i)*interval,close=99.2+i*.02;
    return {at,completedAt:at+interval-1,open:close-.01,high:close+.17,low:close-.19,close,volume:150+i};
  });
}
test("server candle research only accepts 48+ recent contiguous, completed 15m observations", () => {
  const now=1_900_000_000_000, rows=syntheticResearchCandles(now);
  assert.ok(validateResearchCandles(rows,now));
  assert.equal(validateResearchCandles(rows.slice(-47),now),false);
  assert.equal(validateResearchCandles(rows,now+33*60000),false);
  assert.equal(validateResearchCandles([...rows.slice(0,-1),{...rows.at(-1),completedAt:now+60_000}],now),false);
  assert.equal(validateResearchCandles([...rows.slice(0,-1),{...rows.at(-1),at:rows.at(-2).at}],now),false);
  assert.equal(validateResearchCandles([...rows.slice(0,-1),{...rows.at(-1),high:0}],now),false);
  assert.equal(validateResearchCandles([...rows.slice(0,-1),{...rows.at(-1),volume:NaN}],now),false);
});
test("pure plan is never order-authoritative and exposes priced levels as research only", () => {
  const now=1_900_000_000_000;
  const p=buildCommandCandleResearch("BTC",syntheticResearchCandles(now),now);
  assert.ok(p);
  assert.equal(p.kind,"VETO_CLOSED_CANDLE_RESEARCH_ONLY");
  assert.equal(p.admissionVerified,false);
  assert.equal(p.allowsTrading,false);
  assert.equal(p.candleCount,48);
  assert.ok(p.long);
  assert.ok(p.short);
  assert.ok(p.long.stop<p.long.entry && p.long.entry<p.long.takeProfit1 && p.long.takeProfit1<p.long.takeProfit2);
  assert.ok(p.short.stop>p.short.entry && p.short.entry>p.short.takeProfit1 && p.short.takeProfit1>p.short.takeProfit2);
  assert.ok(Math.abs((p.long.takeProfit1-p.long.entry)/(p.long.entry-p.long.stop)-1.5)<.00001);
  assert.ok(Math.abs((p.short.entry-p.short.takeProfit2)/(p.short.stop-p.short.entry)-2.5)<.00001);
  assert.equal(buildCommandCandleResearch("NOT_A_COIN",syntheticResearchCandles(now),now),null);
});
test("server-only read function is allowlisted, bounded and has no client supplied approval", () => {
  assert.match(researchServer,/createServerFn\(\{method:"GET"\}\)/);
  assert.match(researchServer,/\.validator\(/);
  assert.match(researchServer,/SYMBOLS\.has\(raw\.symbol\)/);
  assert.match(researchServer,/AbortSignal\.timeout\(6_500\)/);
  assert.match(researchServer,/observedClosedCandles\(normalized,Date\.now\(\)\)/);
  assert.match(researchServer,/buildCommandCandleResearch\(symbol,observed,Date\.now\(\)\)/);
  assert.doesNotMatch(researchServer,/placeOrder|executeOrder|submitOrder|privateKey/);
  assert.doesNotMatch(researchServer,/clientAdmission|tradeAuthorized|isAuthorized|walletAddress/);
});
test("research UI shows levels only when actual VETO directional admission matches", () => {
  assert.match(researchUI,/classifyOpportunity\(snapshot,now\)==="ENTRY"/);
  assert.match(researchUI,/const canPresent=Boolean\(approved && direction && plan/);
  assert.match(researchUI,/selected \? <>/);
  assert.match(researchUI,/getCommandCandleResearch\(\{data:\{symbol\}\}\)/);
  assert.match(researchUI,/No executable recommendation/);
  assert.match(live, /<VetoCandleResearch snapshot=\{focus\} now=\{radar\.now\} ru=\{ru\}/);
});


test("original Eye styles and responsive globe layout are activated inside Mini App", () => {
  assert.match(view, /className="vc-original-eye veto-client-shell"/);
  assert.match(view, /<VetoWorldEye ru=\{ru\}[\s\S]*?compactLayout/);
  assert.doesNotMatch(view, /vc-eye-intro/);
  const css = readFileSync(new URL("../src/components/mini/veto-command-mini.css",import.meta.url),"utf8");
  assert.match(css,/\.vc-original-eye\.veto-client-shell \.veto-world-eye__stage/);
  assert.match(css,/\.vc-original-eye\.veto-client-shell \.veto-world-eye__canvas-wrap/);
  assert.match(css,/\.vc-original-eye\.veto-client-shell \.veto-world-eye__desk/);
  assert.match(css,/@container \(max-width:330px\)/);
  const original = readFileSync(new URL("../src/components/world/veto-world-eye.tsx",import.meta.url),"utf8");
  assert.match(original,/compactLayout=false/);
  assert.match(original,/parent\.getBoundingClientRect\(\)\.width/);
  assert.match(original,/compactEyeSurface\(width\)\.height/);
  assert.match(original,/\},\[compactLayout\]\);/);
});


test("mobile Eye globe is the first source-led viewport and real radar follows Earth", () => {
  const eye=readFileSync(new URL("../src/components/world/veto-world-eye.tsx",import.meta.url),"utf8");
  assert.match(eye,/const radar=<EyeEventRadar/);
  assert.match(eye,/\{!compactLayout \? radar : null\}/);
  assert.match(eye,/\{compactLayout \? <div className="veto-world-eye__mobile-radar">\{radar\}<\/div> : null\}/);
  assert.ok(eye.indexOf("veto-world-eye__mobile-radar")>eye.indexOf("veto-world-eye__canvas-wrap"));
  assert.ok(eye.indexOf("veto-world-eye__mobile-radar")<eye.indexOf("veto-world-eye__desk"));
  assert.match(eye,/Вращай Землю одним пальцем/);
});
test("compact source geometry keeps globe inside all screen widths and zoom levels", () => {
  for (const width of [240,260,280,320,350,375,390,430,490,560,700]){
    const surface=compactEyeSurface(width);
    assert.equal(surface.width,width);
    for (const zoom of [.76,1,1.23]){
      const p=eyeGeometry(surface,zoom);
      assert.ok(p.cx-p.radius>=14,"cropped left: "+width+"/"+zoom);
      assert.ok(p.cx+p.radius<=width-14,"cropped right: "+width+"/"+zoom);
      assert.ok(p.cy-p.radius>=14,"cropped top: "+width+"/"+zoom);
      assert.ok(p.cy+p.radius<=surface.height-14,"cropped bottom: "+width+"/"+zoom);
    }
  }
});


test("mobile Eye provides tactile regional shortcuts without overwhelming first viewport", () => {
  const source=readFileSync(new URL("../src/components/world/veto-world-eye.tsx",import.meta.url),"utf8");
  const css=readFileSync(new URL("../src/components/mini/veto-command-mini.css",import.meta.url),"utf8");
  assert.match(source,/className="veto-world-eye__mobile-hubs-track"/);
  assert.match(source,/\{HUBS\.map\(hub=><button type="button"/);
  assert.match(source,/aria-pressed=\{selected===hub\.id\}/);
  assert.match(source,/onClick=\{\(\)=>focus\(hub\)\}/);
  assert.match(css,/scroll-snap-type:x proximity/);
  assert.match(css,/scrollbar-width:none/);
  assert.match(css,/veto-world-eye__mobile-hubs-track button:focus-visible/);
  assert.match(source,/aria-controls="veto-eye-details"/);
  assert.match(source,/aria-expanded=\{detailsOpen\}/);
  assert.match(source,/hidden=\{compactLayout&&!detailsOpen\}/);
  assert.match(css,/\.veto-world-eye__desk\[hidden\]\s*\{\s*display:none!important/);
  assert.match(source,/if\(compactLayout\)setDetailsOpen\(true\)/);
  assert.match(source,/scrollEvidence\("veto-eye-stage"\)/);
});


test("mobile pinch zoom is clamped and never exceeds the globe drawing geometry",()=>{
  assert.equal(pinchEyeZoom(1,100,110),1.1);
  assert.equal(pinchEyeZoom(1,100,200),1.23);
  assert.equal(pinchEyeZoom(1,100,10),.76);
  assert.equal(pinchEyeZoom(1,0,200),1);
  assert.equal(pinchEyeZoom(1,100,NaN),1);
  for(const width of [240,320,390,560,700]){
    const size=compactEyeSurface(width);
    for(const nextDist of [15,50,100,150,500]){
      const zoom=pinchEyeZoom(1,100,nextDist);
      const g=eyeGeometry(size,zoom);
      assert.ok(g.cx-g.radius>=14&&g.cx+g.radius<=size.width-14);
      assert.ok(g.cy-g.radius>=14&&g.cy+g.radius<=size.height-14);
    }
  }
});
test("pinch input and source event focus remain scoped to compact Eye",()=>{
  const eye=readFileSync(new URL("../src/components/world/veto-world-eye.tsx",import.meta.url),"utf8");
  const css=readFileSync(new URL("../src/components/mini/veto-command-mini.css",import.meta.url),"utf8");
  assert.match(eye,/touchPoints=useRef<Map<number/);
  assert.match(eye,/pinchEyeZoom\(pinch.current.zoom,pinch.current.distance,distance\)/);
  assert.match(eye,/if\(compactLayout&&touchPoints.current.has\(event.pointerId\)\)/);
  assert.match(eye,/setZoom\(frame.current.zoom\)/);
  assert.match(eye,/scrollEvidence\("veto-eye-stage"\)/);
  assert.match(eye,/className="veto-world-eye__selected-peek"/);
  assert.match(eye,/scrollEvidence\("veto-eye-details"\)/);
  assert.match(css,/\.vc-original-eye\.veto-client-shell \.veto-world-eye__selected-peek/);
});


test("Telegram gets public auto chart but no trading permissions",()=>{
 assert.equal(commandFeatureEnabled("TELEGRAM","PUBLIC_CHART"),true);
 assert.equal(commandFeatureEnabled("WEB","PUBLIC_CHART"),true);
 assert.equal(commandFeatureEnabled("TELEGRAM","CRYPTO_DECISIONS"),false);
 assert.equal(commandFeatureEnabled("TELEGRAM","TRADE_PLAN"),false);
 assert.equal(commandFeatureEnabled("TELEGRAM","LIVE_ORDERS"),false);
 assert.match(view,/surface === "TELEGRAM" \? TELEGRAM_NAV_TABS : WEB_NAV_TABS/);
 assert.match(view,/import\("\.\/veto-auto-chart"\)/);
 assert.match(view,/<VetoAutoChart ru=\{ru\} initialSymbol=\{chartSymbol\} selectionRevision=\{chartJumpRevision\}[\s\S]*?active=\{tab === "chart"\} onAskAI=\{openAIFor\}[\s\S]*?surface==="TELEGRAM"\?\{onOpenLive:/);
 assert.match(view,/navigate\("chart"\)/);
 assert.doesNotMatch(autoChartUI,/placeOrder|executeOrder|submitOrder|walletPrivateKey/);
});
function fixtureChart(tf="15m",len=92,now=2_000_000_000_000) {
 const ms=AUTO_CHART_MS[tf],last=Math.floor((now-ms)/ms)*ms;
 return Array.from({length:len},(_,i)=>{
  const at=last-(len-i-1)*ms,trend=90+i*.11,wave=Math.sin(i*.61)*1.3;
  const close=trend+wave,open=close-.08;
  return {at,closedAt:at+ms-1,open,high:Math.max(open,close)+.55,low:Math.min(open,close)-.54,close,volume:20+i};
 });
}
test("verified multi-timeframe market observations reject missing, stale and future candles",()=>{
 const now=2_000_000_000_000;
 for(const tf of AUTO_CHART_INTERVALS){
  const bars=fixtureChart(tf,92,now);
  assert.equal(verifyAutoChartBars(bars,tf,now).length,92);
  assert.equal(verifyAutoChartBars(bars.slice(0,-1),tf,now).length,91);
  assert.deepEqual(verifyAutoChartBars(bars,tf,now+5*AUTO_CHART_MS[tf]),[]);
  assert.deepEqual(verifyAutoChartBars([...bars.slice(0,-1),{...bars.at(-1),close:0}],tf,now),[]);
  assert.deepEqual(verifyAutoChartBars([...bars.slice(0,-1),{...bars.at(-1),closedAt:now+50000}],tf,now),[]);
  assert.deepEqual(verifyAutoChartBars([...bars.slice(0,-1),{...bars.at(-1),at:bars.at(-2).at}],tf,now),[]);
 }
 assert.equal(AUTO_CHART_SYMBOLS.length,10);
});
test("auto chart computes EMA, RSI, ATR, pivots and Fibonacci without trade prediction",()=>{
 const bars=verifyAutoChartBars(fixtureChart(), "15m", 2_000_000_000_000);
 const analysis=analyzeAutoChart(bars);
 assert.ok(analysis);
 assert.equal(analysis.ema20.length,bars.length);
 assert.equal(analysis.ema50.length,bars.length);
 assert.equal(analysis.ema20[0],null);
 assert.equal(analysis.ema50[48],null);
 assert.ok(analysis.ema20.at(-1)>0);
 assert.ok(analysis.ema50.at(-1)>0);
 assert.ok(analysis.rsi14>=0&&analysis.rsi14<=100);
 assert.ok(analysis.atr14>0);
 assert.ok(["UP","DOWN","SIDEWAYS"].includes(analysis.trend));
 assert.ok(analysis.fibonacci && analysis.fibonacci.levels.length===5);
 assert.ok(analysis.fibonacci.levels.every(x=>x.price>0));
 assert.ok(analysis.warnings.includes("NO_PROFIT_PROBABILITY_OR_TRADE_ADMISSION"));
});
test("public multi-timeframe server reader is constrained to allowlisted closed candles",()=>{
 assert.match(autoChartServer,/createServerFn\(\{method:"GET"\}\)/);
 assert.match(autoChartServer,/symbols\.has\(raw\.symbol\)/);
 assert.match(autoChartServer,/intervals\.has\(raw\.interval\)/);
 assert.match(autoChartServer,/AbortSignal\.timeout\(6500\)/);
 assert.match(autoChartServer,/const completed=bars\.filter\(b=>b\.closedAt<=now\)/);
 assert.match(autoChartServer,/verifyAutoChartBars\(completed,interval,now\)/);
 assert.match(autoChartServer,/analyzeAutoChart\(verified\)/);
 assert.doesNotMatch(autoChartServer,/orderSubmission|executeOrder|privateKey|telegramInitData/);
 assert.match(autoChartUI,/getVetoAutoChart\(\{data:\{symbol,interval\}\}\)/);
 assert.match(autoChartUI,/HYPERLIQUID \/ CLOSED/);
});

test("Telegram Home opens original EYE while preserving one source-backed globe workspace",()=>{
  const start=view.indexOf("function WorldNow(");
  const end=view.indexOf("function WebSignals(",start);
  const home=view.slice(start,end);
  assert.ok(start>0&&end>start);
  assert.match(home,/data-screen="telegram-home"/);
  assert.match(home,/vc-home-hero/);
  assert.match(home,/navigate\("chart"\)/);
  assert.match(home,/navigate\("eye"\)/);
  assert.match(home,/navigate\("ai"\)/);
  assert.match(home,/navigate\("agent"\)/);
  assert.doesNotMatch(home,/useWorldEvents\(|NASA|USGS|events\.slice|useDecisionRadar|<VetoWorldEye|<SourceAI/);
  assert.doesNotMatch(home,/LONG\/SHORT.*here.*ready|\bENTER_LONG\b|\bENTER_SHORT\b/);
  assert.match(home,/no.*confirmed|require verified|нет.*провер|не называем данные живыми/i);
});
test("Mini App shows one dedicated Eye, one AI and one Chart workspace; Web shell remains separate",()=>{
  const css=readFileSync(new URL("../src/components/mini/veto-command-mini.css",import.meta.url),"utf8");
  assert.match(view,/tab === "eye" \? <OriginalEye/);
  assert.match(view,/tab === "ai" \?/);
  assert.match(view,/tab === "chart"/);
  assert.match(view,/surface === "TELEGRAM" \? "VETO" : <>VETO <em>COMMAND<\/em><\/>/);
  assert.match(css,/\.vc-mini\[data-veto-surface="TELEGRAM"\] \.vc-home/);
  assert.match(view,/now: words\(ru, "Домой", "Home"\)/);
  assert.doesNotMatch(view,/surface === "TELEGRAM" \? <p className="vc-surface-note"/);
});


test("Telegram mini uses six distinct product workspaces without duplicating VETO EYE or AI on Home",()=>{
  assert.deepEqual([...TELEGRAM_NAV_TABS],["now","live","chart","eye","ai","agent"]);
  assert.deepEqual([...WEB_NAV_TABS],["now","signals","eye","ai","agent","me"]);
  const home=view.slice(view.indexOf("function WorldNow("),view.indexOf("function WebSignals("));
  assert.match(home,/data-screen="telegram-home"/);
  assert.match(home,/navigate\("live"\)/);
  assert.doesNotMatch(home,/useWorldEvents\(|<VetoWorldEye|<SourceAI|<GroundedAssistant/);
  assert.match(view,/surface === "TELEGRAM" && \(tab === "live" \|\| liveVisited\)/);
 assert.match(view,/setChartSymbol\(asset\);\s*setChartJumpRevision\(x=>x\+1\);\s*navigate\("chart"\)/);
  assert.match(view,/initialSymbol=\{chartSymbol\}/);
  assert.match(view,/surface === "TELEGRAM" \? "VETO" : <>VETO <em>COMMAND<\/em><\/>/);
});
test("Pocket Live reuses public Chart source, labels completed candles, never trades",()=>{
  const src=readFileSync(new URL("../src/components/mini/veto-pocket-live.tsx",import.meta.url),"utf8");
  assert.match(src,/getVetoAutoChart\(\{data:\{symbol,interval\}\}\)/);
  assert.match(src,/current\.closedAt/);
  assert.match(src,/expiresAt>Date\.now\(\)/);
  assert.match(src,/onChart\(symbol\)/);
  assert.match(src,/CLOSED OHLCV/);
  assert.doesNotMatch(src,/useDecisionRadar|ENTER_LONG|ENTER_SHORT|placeOrder|executeOrder|sendOrder|privateKey/);
});


// Synthetic fixtures below are restricted to deterministic unit tests. None
// are served to users, and no future candles may leak into replay calculations.
function chartEvidenceFixture(count=92){
  const interval=900_000,first=1_900_000_000_000-(1_900_000_000_000%interval);
  return Array.from({length:count},(_,i)=>{
    const at=first+i*interval,price=120+Math.sin(i/3)*2+i*.008;
    return {at,closedAt:at+interval-1,open:price-.18,high:price+.58,
      low:price-.63,close:price,volume:100+i};
  });
}
test("Mini Chart reconstructs every historical overlay as of the selected closed bar, never from future observations",()=>{
  const history=chartEvidenceFixture(),oldWindow=history.slice(0,65);
  const historical=analyzeAutoChart(oldWindow);
  const current=analyzeAutoChart(history);
  assert.ok(historical&&current);
  assert.equal(historical.at,oldWindow.at(-1).closedAt);
  assert.notEqual(historical.latest,current.latest);
  assert.ok(historical.bands.every(b=>b.proof.every(p=>p.at<=oldWindow.at(-1).at)));
  assert.ok(historical.lines.every(l=>l.startAt<=oldWindow.at(-1).at&&l.endAt<=oldWindow.at(-1).at));
  if(historical.fibonacci){
    assert.ok(historical.fibonacci.lowAt<=oldWindow.at(-1).at);
    assert.ok(historical.fibonacci.highAt<=oldWindow.at(-1).at);
  }
  // A manipulated future cannot affect an already completed historical slice.
  const extremeFuture=history.slice(65).map(b=>({...b,close:b.close*7,high:b.high*7,low:b.low*7}));
  const revised=[...oldWindow,...extremeFuture];
  assert.deepEqual(analyzeAutoChart(revised.slice(0,65)),historical);
  assert.match(autoChartUI,/analyzeAutoChart\(data\.bars\.slice\(0,end\)\)/);
  assert.match(autoChartUI,/const first=analysis\.count-visible\.length/);
  assert.match(autoChartUI,/analysis=\{analysis\}/);
  assert.match(autoChartUI,/<Interpretation a=\{analysis\}/);
  assert.match(autoChartUI,/HISTORICAL · NO FUTURE BARS/);
  assert.doesNotMatch(autoChartUI,/const read=data\.analysis/);
});
test("Chart explanation lists actual verified candle timestamps, source prices, and mathematical anchors",()=>{
  const src=readFileSync(new URL("../src/components/mini/veto-auto-chart-evidence.tsx",import.meta.url),"utf8");
  const css=readFileSync(new URL("../src/components/mini/veto-auto-chart-evidence.css",import.meta.url),"utf8");
  const fixture=analyzeAutoChart(chartEvidenceFixture());
  assert.ok(fixture);
  assert.ok(fixture.bands.length>0,"synthetic fixture must actually exercise clustered pivot evidence");
  for(const zone of fixture.bands){
    assert.equal(zone.touches,zone.proof.length);
    assert.ok(zone.proof.length>=2);
    assert.ok(zone.proof.every(p=>p.at<=fixture.at&&p.price>0));
    assert.ok(zone.proof.every((p,i,a)=>i===0||a[i-1].at<p.at));
  }
  for(const line of fixture.lines){
    assert.ok(line.startAt<line.endAt);
    assert.ok(line.endAt<=fixture.at);
  }
  if(fixture.fibonacci){
    assert.ok(fixture.fibonacci.lowAt<=fixture.at);
    assert.ok(fixture.fibonacci.highAt<=fixture.at);
  }
  assert.match(src,/zone\.proof\.map/);
  assert.match(src,/line\.startAt/);
  assert.match(src,/fib\.lowAt/);
  assert.match(src,/fib\.highAt/);
  assert.match(src,/aria-pressed=\{chosen===/);
  assert.match(autoChartUI,/VetoAutoChartEvidence key=\{key\+"\/"\+analysis\.at\}/);
  assert.match(css,/vc-chart-proof__choices/);
  assert.doesNotMatch(src,/executeOrder|submitOrder|placeOrder|privateKey/);
});

test("LIVE to Chart navigation passes selected asset and chart replay stays point-in-time",()=>{
 assert.match(view,/setChartSymbol\(asset\);\s*setChartJumpRevision\(x=>x\+1\);\s*navigate\("chart"\)/);
 assert.match(view,/<VetoAutoChart ru=\{ru\} initialSymbol=\{chartSymbol\} selectionRevision=\{chartJumpRevision\}[\s\S]*?active=\{tab === "chart"\} onAskAI=\{openAIFor\}[\s\S]*?surface==="TELEGRAM"\?\{onOpenLive:/);
  assert.match(autoChartUI,/const cappedOffset=Math\.min\(offset,maxOffset\)/);
  assert.match(autoChartUI,/data\.bars\.slice\(0,end\)/);
  assert.match(autoChartUI,/<ChartCanvas key=\{key\} data=\{data\} analysis=\{analysis\}/);
  assert.match(autoChartUI,/<VetoAutoChartEvidence key=\{key\+"\/"\+analysis\.at\}/);
});


test("Telegram chart stays mounted across tabs without background polling", () => {
  assert.match(view, /chartVisited/);
  assert.match(view, /hidden=\{tab !== "chart"\}/);
 assert.match(view,/<VetoAutoChart ru=\{ru\} initialSymbol=\{chartSymbol\} selectionRevision=\{chartJumpRevision\}[\s\S]*?active=\{tab === "chart"\} onAskAI=\{openAIFor\}[\s\S]*?surface==="TELEGRAM"\?\{onOpenLive:/);
  assert.match(autoChartUI, /if\(!active\)return/);
  assert.match(autoChartUI, /previousSelection\.current\.symbol===initialSymbol/);
});

test("Auto Chart preserves only unexpired verified candles during refresh and resumes in foreground", () => {
  assert.match(autoChartUI, /if\(cancelled\|\|inFlight\|\|document\.visibilityState==="hidden"\)return/);
  assert.match(autoChartUI, /response\.symbol===symbol&&response\.interval===interval/);
  assert.match(autoChartUI, /response\.expiresAt>now/);
  assert.match(autoChartUI, /prev\.data\.expiresAt>now/);
  assert.match(autoChartUI, /document\.addEventListener\("visibilitychange",onForeground\)/);
  assert.match(autoChartUI, /window\.addEventListener\("focus",onForeground\)/);
  assert.match(autoChartUI, /document\.removeEventListener\("visibilitychange",onForeground\)/);
  assert.match(autoChartUI, /window\.removeEventListener\("focus",onForeground\)/);
  assert.match(autoChartUI, /disabled=\{refreshing\}/);
});

test("Telegram SDK remounts without removing a shared loading script", () => {
  assert.match(telegramRoute, /script\.addEventListener\("load", initialize\)/);
  assert.match(telegramRoute, /script\?\.removeEventListener\("load", initialize\)/);
  assert.doesNotMatch(telegramRoute, /script\.remove\(\)/);
  assert.doesNotMatch(telegramRoute, /\.initDataUnsafe\b/);
});

test("Pocket LIVE retains controls while hidden without polling or unverified price promotion", () => {
  assert.match(view, /liveVisited/);
 assert.match(view,/<VetoPocketLive ru=\{ru\} initialSymbol=\{chartSymbol\} selectionRevision=\{liveJumpRevision\}[\s\S]*?active=\{tab === "live"\}/);
  assert.match(pocketLiveUI, /if\(!active\)return/);
  assert.match(pocketLiveUI, /inFlight\|\|document\.visibilityState==="hidden"/);
  assert.match(pocketLiveUI, /response\.symbol===symbol&&response\.interval===interval/);
  assert.match(pocketLiveUI, /response\.expiresAt>now/);
  assert.match(pocketLiveUI, /document\.addEventListener\("visibilitychange",onForeground\)/);
  assert.match(pocketLiveUI, /document\.removeEventListener\("visibilitychange",onForeground\)/);
  assert.match(pocketLiveUI, /result=status\.key===key&&status\.result&&status\.result\.expiresAt>sourceNow/);
  assert.doesNotMatch(pocketLiveUI, /Math\.random\(|placeOrder\(|submitOrder\(/);
});

test("Telegram source AI and full globe styles are loaded only when their tabs open", () => {
  assert.match(view,/import\("\.\/veto-source-ai"\)/);
  assert.match(view,/<SourceAI ru=\{ru\} active=\{tab === "ai"\} initialQuestion=\{aiQuestion\}[\s\S]*?initialQuestionRevision=\{aiHandoffId\} initialChartEvidence=\{aiChartEvidence\}[\s\S]*?onOpenChart=\{asset=>/);
  assert.match(sourceAi,/useWorldEvents\(Boolean\(active&&question&&intent\.kind==="WORLD"&&!chartQuestionActive\)\)/);
  assert.match(sourceAi,/answerWorldQuestion\(/);
  assert.doesNotMatch(view,/import \{ useWorldEvents/);
  assert.doesNotMatch(view,/^import ["']@\/components\/world\/veto-world-eye\.css/m);
  assert.match(view,/import\("@\/components\/world\/veto-world-eye\.css"\)/);
  assert.doesNotMatch(sourceAi,/executeOrder|submitOrder|placeOrder|privateKey|ENTER_LONG/);
});

test("mini workspace failures are contained and do not remove shell navigation", () => {
  assert.match(view,/import \{ VetoMiniBoundary \}/);
  assert.ok((view.match(/<VetoMiniBoundary ru=\{ru\}>/g)||[]).length>=5);
  assert.match(miniBoundary,/getDerivedStateFromError/);
  assert.match(miniBoundary,/role="alert"/);
  assert.match(miniBoundary,/window\.location\.reload\(\)/);
  assert.doesNotMatch(miniBoundary,/executeOrder|fetch\(/);
});

test("command mini regression suite is included in existing prebuild CI gate", () => {
  const pkg=JSON.parse(readFileSync(new URL("../package.json",import.meta.url),"utf8"));
  assert.match(pkg.scripts.prebuild,/npm run test:command-mini/);
});

test("point-in-time chart answers use only a selected verified analysis and disclose mode",()=>{
  const bars=chartEvidenceFixture(), cutoff=analyzeAutoChart(bars.slice(0,65));
  assert.ok(cutoff);
  const context={symbol:"BTC",interval:"15m"};
  const zones=explainVetoChart("Где поддержка?",cutoff,context,true);
  assert.equal(zones.mode,"CHART_RULES_ONLY");
  assert.match(zones.answer,/BTC.*15m/);
  assert.match(zones.evidence[1],/UTC/);
  assert.ok(zones.evidence.every(row=>typeof row==="string"));
  const combo=explainVetoChart("Объясни RSI и ATR",cutoff,context,true);
  assert.match(combo.answer,/RSI14/);
  assert.match(combo.answer,/ATR14/);
  const trade=explainVetoChart("Дай LONG с SL и TP",cutoff,context,true);
  assert.match(trade.answer,/не подключён|не рассчитывается/);
  assert.doesNotMatch(trade.answer,/Разрешён LONG|ENTER_LONG/);
  const fib=explainVetoChart("Фибоначчи",cutoff,context,true);
  assert.match(fib.answer,/55/);
  const time=new Date(cutoff.at).toISOString().slice(0,16).replace("T"," ");
  assert.ok(fib.answer.includes(time));
  assert.match(autoChartUI,/explainVetoChart\(question,analysis,\{symbol,interval\},ru\)/);
  assert.match(autoChartUI,/<ChartQuestions key=\{key\} analysis=/);
});

test("public source answers never decorate unsupported questions with unrelated events",()=>{
  const now=1_900_000_000_000;
  const quake={id:"usgs:x",title:"M5.1 near Country A",category:"earthquake",
    latitude:12,longitude:22,observedAt:now-1000,source:"USGS",
    sourceUrl:"https://earthquake.usgs.gov/earthquakes/eventpage/x",magnitude:5.1};
  const fire={id:"nasa:y",title:"Wildfire in Region B",category:"wildfire",
    latitude:10,longitude:20,observedAt:now-2000,source:"NASA EONET",
    sourceUrl:"https://eonet.gsfc.nasa.gov/api/v3/events/y",magnitude:null};
  const feeds=[{source:"USGS",state:"ready",fetchedAt:now,count:1},
    {source:"NASA EONET",state:"ready",fetchedAt:now,count:1}];
  const unsupported=answerWorldQuestion("Какая прибыль BTC сегодня?",[quake,fire],feeds,true,now);
  assert.deepEqual(unsupported.evidence,[]);
  assert.match(unsupported.answer,/Торговые решения/);
  const onlyQuake=answerWorldQuestion("Какие землетрясения?",[quake,fire],feeds,true,now);
  assert.deepEqual(onlyQuake.evidence.map(e=>e.id),["usgs:x"]);
  assert.match(onlyQuake.answer,/5\.1/);
  const engine=answerWorldQuestion("Работает ли Decision Engine?",[quake,fire],feeds,true,now);
  assert.deepEqual(engine.evidence,[]);
  assert.match(engine.answer,/не подключены/);
  const unmatched=answerWorldQuestion("Что с незнакомой страной ZZZ?",[quake,fire],feeds,true,now);
  assert.deepEqual(unmatched.evidence,[]);
  const unavailable=answerWorldQuestion("Последние события",[quake,fire],
    [{source:"USGS",state:"error",fetchedAt:null,count:0}],true,now);
  assert.deepEqual(unavailable.evidence,[]);
  const current=answerWorldQuestion("Последние события",[{...quake,observedAt:now-8*86400000}],feeds,true,now);
  assert.deepEqual(current.evidence,[]);
  assert.match(sourceAi,/result\?\.evidence\.map/);
  assert.doesNotMatch(sourceAi,/latest\.sourceUrl/);
  assert.doesNotMatch(sourceAi,/latest\.title/);
});

test("historical replay anchor remains fixed when new candles arrive",()=>{
 const history=chartEvidenceFixture(112),cutoff=history[71].at;
 const before=selectChartReplayCutoff(history,cutoff);
 assert.deepEqual(before,{end:72,offset:40,missing:false});
 const newest={...history.at(-1),at:history.at(-1).at+900000,
    closedAt:history.at(-1).closedAt+900000};
 const after=selectChartReplayCutoff([...history,newest],cutoff);
 assert.deepEqual(after,{end:72,offset:41,missing:false});
 assert.deepEqual(selectChartReplayCutoff(history,null),{end:112,offset:0,missing:false});
 assert.equal(selectChartReplayCutoff(history,history[12].at).missing,true);
 assert.equal(selectChartReplayCutoff(history,12345).missing,true);
 assert.match(autoChartUI,/selectChartReplayCutoff\(data\?\.bars\?\?\[\],replayAt\)/);
 assert.match(autoChartUI,/setReplayAt\(data!\.bars\[data!\.bars\.length-1-next\]!\.at\)/);
 assert.match(autoChartUI,/replay\.missing&&data/);
});

test("original VETO server read model fails closed when worker or public views are missing",()=>{
 const now=1_900_000_000_000,empty={runtime:null,state:null,safety:null,admission:null,consensus:null};
 const result=projectEngineReadOnly("BTC",empty,now);
 assert.equal(result.state,"OFFLINE");
 assert.equal(result.reason,"READ_MODEL_UNREACHABLE");
 assert.equal(result.marketState,null);
 assert.equal(result.admission.status,"UNVERIFIED");
 assert.equal(result.executionEnabled,false);
 assert.match(explainEngineReadOnly(result,true),/не подтверждена/);
 assert.throws(()=>projectEngineReadOnly("UNKNOWN",empty,now),/ENGINE_SYMBOL_NOT_ALLOWED/);
});
test("real VETO public evidence needs fresh heartbeat + safety + state; admission remains non-executable",()=>{
 const now=1_900_000_000_000,stamp=(delta)=>new Date(now+delta).toISOString();
 const runtime={worker_id:"core-1",heartbeat_at:stamp(-2000),status:"HEALTHY"};
 const state={symbol:"BTC",event_ts:stamp(-2000),market_state:"READY",
  data_quality_score:96,data_quality_status:"GOOD"};
 const safety={symbol:"BTC",event_ts:stamp(-2000),verdict:"CLEAN",safety_score:92};
 const admission={symbol:"BTC",direction:"long",event_ts:stamp(-1500),expires_at:stamp(12000),
   action:"ENTER_LONG",candidate_action:"ENTER_LONG",score:84,confidence:.77,evidence_coverage:85,
   hard_vetoes:[],review_reasons:[],reevaluate_when:["NEXT_EVIDENCE"],factors:{quality:80},
   model_version:"read-model-1"};
 const consensus={instrument_id:"BTC-USDT:perpetual",observed_at:stamp(-15000),
   state:"READY",disagreement_score:12,active_providers:["VETO_CORE","KRONOS"]};
 const rows={runtime:[runtime],state:[state],safety:[safety],admission:[admission],consensus:[consensus]};
 const fresh=projectEngineReadOnly("BTC",rows,now);
 assert.equal(fresh.state,"OBSERVED");
 assert.equal(fresh.validUntil,now+12_000);
 assert.equal(freshEnginePacket(fresh,now),true);
 assert.equal(freshEnginePacket(fresh,now+11_999),true);
 assert.equal(freshEnginePacket(fresh,now+12_000),false);
 assert.equal(freshEnginePacket(fresh,now+25_001),false);
 assert.equal(freshEnginePacket(fresh,now-10_000),false);
 assert.equal(fresh.workerStatus,"HEALTHY");
 assert.equal(fresh.consensus.state,"READY");
 const insufficient=projectEngineReadOnly("BTC",{
  ...rows,consensus:[{...consensus,active_providers:["VETO_CORE"]}],
 },now);
 assert.equal(insufficient.state,"OBSERVED");
 assert.equal(insufficient.consensus.state,"INSUFFICIENT");
 assert.equal(insufficient.consensus.disagreement,null);
 const missingScore=projectEngineReadOnly("BTC",{
  ...rows,consensus:[{...consensus,disagreement_score:Number.NaN}],
 },now);
 assert.equal(missingScore.consensus.state,"INSUFFICIENT");

 const expiringAdmission=projectEngineReadOnly("BTC",{
  ...rows,admission:[{...admission,expires_at:stamp(500)}],
 },now);
 assert.equal(expiringAdmission.validUntil,now+500);
 assert.equal(freshEnginePacket(expiringAdmission,now+500),false);
 const nearingConsensusDeadline=projectEngineReadOnly("BTC",{
  ...rows,consensus:[{...consensus,observed_at:stamp(-15*60_000+500)}],
 },now);
 assert.equal(nearingConsensusDeadline.consensus.state,"READY");
 assert.equal(nearingConsensusDeadline.validUntil,now+500);
 assert.equal(freshEnginePacket(nearingConsensusDeadline,now+500),false);
 assert.equal(fresh.admission.status,"FRESH_PUBLICATION");
 assert.equal(fresh.admission.observedAction,"ENTER_LONG");
 assert.equal(fresh.executionEnabled,false);
 assert.match(explainEngineReadOnly(fresh,true),/не торговый допуск/);
 const blocked=projectEngineReadOnly("BTC",{...rows,runtime:[{...runtime,heartbeat_at:stamp(-100000)}]},now);
 assert.equal(blocked.state,"OFFLINE");
 assert.equal(blocked.reason,"WORKER_HEARTBEAT_MISSING_OR_STALE");
 assert.equal(blocked.admission.observedAction,null);
 const staleState=projectEngineReadOnly("BTC",{...rows,state:[{...state,event_ts:stamp(-16000)}]},now);
 assert.equal(staleState.state,"DEGRADED");
 assert.equal(staleState.admission.observedAction,null);
 const superseded=projectEngineReadOnly("BTC",{
  ...rows,admission:[admission,{
   ...admission,action:"WAIT",candidate_action:"WAIT",
   event_ts:stamp(-500),
  }],
 },now);
 assert.equal(superseded.admission.status,"FRESH_PUBLICATION");
 assert.equal(superseded.admission.observedAction,"WAIT");
 const malformedLatest=projectEngineReadOnly("BTC",{
  ...rows,admission:[admission,{
   ...admission,action:"WAIT",candidate_action:"WAIT",confidence:NaN,
   event_ts:stamp(-500),
  }],
 },now);
 assert.equal(malformedLatest.admission.status,"UNVERIFIED");
 assert.equal(malformedLatest.admission.observedAction,null);
 const olderConsensus=projectEngineReadOnly("BTC",{
  ...rows,consensus:[
    consensus,{...consensus,observed_at:stamp(-1000),state:"INSUFFICIENT"},
  ],
 },now);
 assert.equal(olderConsensus.consensus.state,"INSUFFICIENT");
 const conflict=projectEngineReadOnly("BTC",{...rows,admission:[admission,{
  ...admission,direction:"short",action:"ENTER_SHORT",candidate_action:"ENTER_SHORT",
 }]},now);
 assert.equal(conflict.admission.status,"UNVERIFIED");
 const missing=projectEngineReadOnly("BTC",{...rows,admission:null},now);
 assert.equal(missing.state,"DEGRADED");
 assert.equal(missing.admission.observedAction,null);
});
test("Telegram VETO Core gateway is limited to known public views, with no mutation or direct order path",()=>{
 const api=readFileSync(new URL("../src/components/mini/veto-engine-readonly.functions.ts",import.meta.url),"utf8");
 const panel=readFileSync(new URL("../src/components/mini/veto-engine-readonly.tsx",import.meta.url),"utf8");
 const domain=readFileSync(new URL("../src/domain/veto-engine-readonly.ts",import.meta.url),"utf8");
 for(const view of ["veto_runtime_health_latest","veto_market_state_latest","veto_market_safety_latest",
  "veto_trade_admission_latest","veto_multimodel_consensus_latest"]){
  assert.ok(api.includes("/"+view+"?select="),view);
 }
 assert.match(api,/fetchPublicReadModelRows/);
 assert.match(api,/createServerFn\(\{method:"GET"\}\)/);
 assert.match(api,/PRODUCTION_DECISION_SYMBOLS/);
 assert.match(api,/Promise\.allSettled/);
 assert.doesNotMatch(api,/POST|PATCH|DELETE|service_role|supabaseAdmin|placeOrder|tradeExecution/);
 assert.match(panel,/getVetoEngineReadOnly\(\{data:\{symbol\}\}\)/);
 assert.match(panel,/document\.visibilityState==="hidden"/);
 assert.match(pocketLiveUI,/<VetoEngineReadOnly ru=\{ru\} symbol=\{symbol\} active=\{active\}/);
 assert.match(autoChartUI,/<VetoEngineReadOnly ru=\{ru\} symbol=\{symbol\} active=\{active\}/);
 assert.match(sourceAi,/explainEngineReadOnly/);
 assert.match(domain,/executionEnabled:false/);
});

test("VETO AI routes financial questions without manufacturing market evidence",()=>{
 assert.deepEqual(routeVetoAiQuestion("Что VETO говорит по BTC?"),{
  kind:"ENGINE",symbol:"BTC",representative:false,
 });
 assert.deepEqual(routeVetoAiQuestion("А Ethereum?"),{
  kind:"ENGINE",symbol:"ETH",representative:false,
 });
 assert.deepEqual(routeVetoAiQuestion("Работает ли движок VETO?"),{
  kind:"ENGINE",symbol:"BTC",representative:true,
 });
 assert.deepEqual(routeVetoAiQuestion("Почему рынок падает?"),{kind:"NEEDS_ASSET"});
 assert.deepEqual(routeVetoAiQuestion("Какой прогноз по криптовалютам?"),{kind:"NEEDS_ASSET"});
 assert.deepEqual(routeVetoAiQuestion("Какие землетрясения сейчас?"),{kind:"WORLD"});
 assert.deepEqual(routeVetoAiQuestion("Какие источники?"),{kind:"WORLD"});
 assert.match(sourceAi,/intent\.kind==="NEEDS_ASSET"/);
 assert.match(sourceAi,/selectFreshEnginePublication\(null,engine\.packet,symbol\?\?"",clock,"RECEIVED"\)/);
 assert.match(sourceAi,/document\.addEventListener\("visibilitychange",onForeground\)/);
 assert.match(sourceAi,/document\.removeEventListener\("visibilitychange",onForeground\)/);
 assert.match(sourceAi,/className="vc-ai-recheck"/);
 assert.match(sourceAi,/onClick=\{\(\)=>setEngineRevision\(x=>x\+1\)\}/);
 assert.match(sourceAi,/\[question,symbol,engineRevision,active,chartQuestionActive\]/);
 assert.match(sourceAi,/disabled=\{engine\.busy\}/);
});

test("public world events are demand-driven and original engine queries have bounded timeouts",()=>{
 const hook=readFileSync(new URL("../src/components/world/use-world-events.ts",import.meta.url),"utf8");
 const api=readFileSync(new URL("../src/components/mini/veto-engine-readonly.functions.ts",import.meta.url),"utf8");
 assert.match(hook,/useWorldEvents\(enabled=true\)/);
 assert.match(hook,/if\(!enabled\)\{/);
 assert.match(hook,/setSnapshot\(\{events:\[\],feeds:emptyFeeds\(\)\}\)/);
 assert.match(hook,/setRefreshing\(false\);return;/);
 assert.match(sourceAi,/useWorldEvents\(Boolean\(active&&question&&intent\.kind==="WORLD"&&!chartQuestionActive\)\)/);
 assert.match(api,/const timer=setTimeout\(\(\)=>controller\.abort\(\),timeoutMs\)/);
 assert.match(api,/finally\{clearTimeout\(timer\);\}/);
 assert.match(api,/let runtime:RuntimeHealth\[\]\|null=null/);
 assert.match(api,/if\(!alive\)/);
 assert.doesNotMatch(api,/service_role|executeOrder\(|placeOrder\(/);
});

test("Signal Noir 2026 is scoped to Telegram and preserves the six-workspace contract",()=>{
 assert.match(telegramRoute,/import "@\/components\/mini\/veto-visual-2026\.css"/);
 assert.doesNotMatch(webRoute,/veto-visual-2026/);
 assert.match(view,/className="vc-home-orbit"/);
 assert.match(view,/vc-home-orbit__center/);
 assert.match(view,/vc-home-feature-grid/);
 assert.doesNotMatch(view,/vc-home-module--eye/);
 assert.match(view,/vc-home-module--agent/);
 assert.match(view,/vc-home-module--ai/);
 assert.match(view,/vc-workspace-intro__name/);
 assert.match(view,/className="vc-nav__icon"/);
 assert.match(view,/aria-current=\{tab === name \? "page" : undefined\}/);
 assert.deepEqual(TELEGRAM_NAV_TABS,["now","live","chart","eye","ai","agent"]);
 assert.doesNotMatch(view,/Math\.random\(|new Audio\(|executeOrder|placeOrder/);
});

test("Signal Noir has mobile-safe boundaries, input accessibility and reduced motion",()=>{
 for(const token of [
  '.vc-header-mode','.vc-home-hero','.vc-home-orbit','.vc-home-module',
  '.vc-pocket-live__quote','.vc-chart__hero','.vc-chart__questions',
  '.vc-original-eye','.vc-ai-form','.vc-agent-card','.vc-nav__icon',
  '.vc-chart__inspector',
 ])assert.ok(visualCss.includes(token),token);
 assert.match(visualCss,/\[data-veto-surface="TELEGRAM"\]/);
 assert.match(visualCss,/prefers-reduced-motion:reduce/);
 assert.match(visualCss,/focus-visible/);
 assert.match(visualCss,/env\(safe-area-inset-bottom\)/);
 assert.match(visualCss,/@media \(max-width:355px\)/);
 assert.match(visualCss,/touch-action:manipulation/);
 assert.match(visualCss,/iOS Telegram focus behavior/);
 assert.match(visualCss,/font-size:16px/);
 assert.match(visualCss,/min-height:44px/);
 assert.doesNotMatch(visualCss,/@import\s+url\(|https?:\/\/|url\(data:/);
});

test("interactive chart inspector shows only selected verified completed candles",()=>{
 assert.match(autoChartUI,/const \[selectedAt,setSelectedAt\]=useState<number\|null>\(null\)/);
 assert.match(autoChartUI,/visible\.findIndex\(b=>b\.at===selectedAt\)/);
 assert.match(autoChartUI,/if\(bar\)setSelectedAt\(bar\.at\)/);
 assert.match(autoChartUI,/className="vc-chart__inspector"/);
 assert.match(autoChartUI,/aria-label=\{t\(ru,"Предыдущая свеча"/);
 assert.match(autoChartUI,/aria-label=\{t\(ru,"Следующая свеча"/);
 for(const key of ["open","high","low","close","volume"]){
  assert.ok(autoChartUI.includes("fmt(inspected."+key+")"),key);
 }
 assert.match(autoChartUI,/visible\.length-1/);
 assert.match(autoChartUI,/<ChartCanvas key=\{key\} data=\{data\}/);
 assert.match(autoChartUI,/analysis\.ema20\.at\(-1\)==null\?"—"/);
 assert.match(autoChartUI,/analysis\.ema50\.at\(-1\)==null\?"—"/);

 assert.match(autoChartUI,/<\/svg>\s*<\/div>\s*<div className="vc-chart__inspector"/);
 assert.match(autoChartUI,/className="vc-chart__interactive"/);
 assert.match(visualCss,/\.vc-chart__interactive/);
 assert.match(visualCss,/\.vc-chart__interactive \.vc-chart__viewport/);

 assert.doesNotMatch(autoChartUI,/onClick=\{.*placeOrder/);
});

test("Telegram native back uses one safe UI stack, never closes the app unexpectedly",()=>{
 const route=readFileSync(new URL("../src/routes/command-mini.tsx",import.meta.url),"utf8");
 assert.match(route,/BackButton\?: NativeTelegramBackButton/);
 assert.match(route,/window\.dispatchEvent\(new Event\("veto:telegram-sdk-ready"\)\)/);
 assert.match(view,/const tabHistory=useRef<CommandTab\[\]>\(\[\]\)/);
 assert.match(view,/const goBack=useCallback\(\(\)=>/);
 assert.match(view,/tabHistory\.current\.pop\(\)\?\?"now"/);
 assert.match(view,/button\.onClick\?\.\(handleBack\)/);
 assert.match(view,/button\.offClick\?\.\(handleBack\)/);
 assert.match(view,/button\.hide\?\.\(\)/);
 assert.match(view,/button\.show\?\.\(\)/);
 assert.match(view,/className="vc-workspace-intro__back"/);
 assert.match(visualCss,/\.vc-workspace-intro__back/);
 assert.doesNotMatch(view,/window\.Telegram.*initDataUnsafe/);
});

test("Telegram AI preserves its question when switching tabs but stops polling while hidden",()=>{
 assert.match(view,/const \[aiVisited, setAiVisited\] = useState\(false\)/);
 assert.match(view,/if \(next === "ai"\) setAiVisited\(true\)/);
 assert.match(view,/tab === "ai" \|\| aiVisited/);
 assert.match(view,/<div hidden=\{tab !== "ai"\}>/);
 assert.match(view,/<SourceAI ru=\{ru\} active=\{tab === "ai"\} initialQuestion=\{aiQuestion\}[\s\S]*?initialQuestionRevision=\{aiHandoffId\} initialChartEvidence=\{aiChartEvidence\}[\s\S]*?onOpenChart=\{asset=>/);
 assert.match(sourceAi,/export function SourceAI\(\{ ru,active=true,initialQuestion,initialQuestionRevision=0,initialChartEvidence=null,onOpenChart \}/);
 assert.match(sourceAi,/if\(!active\|\|!symbol\|\|chartQuestionActive\)return/);
 assert.match(sourceAi,/useWorldEvents\(Boolean\(active&&question&&intent\.kind==="WORLD"&&!chartQuestionActive\)\)/);
 assert.match(sourceAi,/\[question,symbol,engineRevision,active,chartQuestionActive\]/);
});

test("chart keyboard interaction follows confirmed candles and preserves OHLCV inspection",()=>{
 assert.match(autoChartUI,/onKeyDown=\{event=>\{/);
 assert.match(autoChartUI,/event\.key==="ArrowLeft"\|\|event\.key==="ArrowRight"/);
 assert.match(autoChartUI,/event\.key==="Home"/);
 assert.match(autoChartUI,/event\.key==="End"/);
 assert.match(autoChartUI,/el\.scrollLeft=point-el\.clientWidth\+margin/);
 assert.match(autoChartUI,/selectedIndex<0\)return/);
 assert.match(autoChartUI,/inspectStep\(event\.key==="ArrowLeft"\?-1:1\)/);
 assert.doesNotMatch(autoChartUI,/placeOrder\(|executeOrder\(/);
});
test("missing core publication has a clear offline screen, never mock worker values",()=>{
 const engine=readFileSync(new URL("../src/components/mini/veto-engine-readonly.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../src/components/mini/veto-engine-readonly.css",import.meta.url),"utf8");
 assert.match(engine,/const unavailable=!pending&&state==="OFFLINE"/);
 assert.match(engine,/className="vc-engine__standby"/);
 assert.match(engine,/packet&&state!=="OFFLINE"/);
 assert.match(engine,/aria-live="polite"/);
 assert.match(css,/\.vc-engine__standby/);
});
test("Chart to SourceAI passes chosen asset with correct Back history and no execution",()=>{
 assert.match(autoChartUI,/onAskAI\?:\(symbol:string,handoff\?:VetoChartAiHandoff\)=>void/);
 assert.match(autoChartUI,/onAskAI\(symbol,data&&analysis\?\{/);
 assert.match(autoChartUI,/className="vc-chart__ask-core"/);
 assert.match(view,/<VetoAutoChart ru=\{ru\} initialSymbol=\{chartSymbol\} selectionRevision=\{chartJumpRevision\}[\s\S]*?active=\{tab === "chart"\} onAskAI=\{openAIFor\}[\s\S]*?surface==="TELEGRAM"\?\{onOpenLive:/);
 assert.match(view,/<SourceAI ru=\{ru\} active=\{tab === "ai"\} initialQuestion=\{aiQuestion\}[\s\S]*?initialQuestionRevision=\{aiHandoffId\} initialChartEvidence=\{aiChartEvidence\}[\s\S]*?onOpenChart=\{asset=>/);
 assert.match(view,/navigate\("ai"\)/);
 assert.match(sourceAi,/setQuestion\(initialQuestion\.trim\(\)\.slice\(0,300\)\)/);
 assert.match(sourceAi,/\[initialQuestion,initialQuestionRevision\]/);
 assert.doesNotMatch(view+autoChartUI+sourceAi,/submitOrder\(|placeOrder\(/);
});

test("Production VETO logo asset used in the header and hero",()=>{
 const mark=readFileSync(new URL("../public/veto-mark.svg",import.meta.url),"utf8");
 assert.match(mark,/viewBox="0 0 40 40"/);
 assert.match(mark,/M8\.5 11\.5 19\.7 29/);
 assert.match(view,/src="\/veto-mark\.svg" alt="" className="vc-mark__asset"/);
 assert.match(view,/src="\/veto-mark\.svg" alt="" className="vc-home-orbit__brand"/);
 assert.match(visualCss,/\.vc-mark__asset/);
 assert.match(visualCss,/\.vc-home-orbit__brand/);
 assert.doesNotMatch(view,/vc-mark__monogram|<span>V<\/span>/);
});

test("public observations expire on a foreground-only clock, even if server polling stalls",()=>{
 const clock=readFileSync(new URL("../src/components/mini/use-public-evidence-clock.ts",import.meta.url),"utf8");
 const engine=readFileSync(new URL("../src/components/mini/veto-engine-readonly.tsx",import.meta.url),"utf8");
 assert.match(clock,/export function usePublicEvidenceClock\(active=true,periodMs=5_000\)/);
 assert.match(clock,/if\(!active\)return/);
 assert.match(clock,/document\.visibilityState==="visible"/);
 assert.match(clock,/setNow\(Date\.now\(\)\)/);
 assert.match(clock,/window\.clearInterval\(interval\)/);
 assert.match(clock,/document\.removeEventListener\("visibilitychange",tick\)/);
 assert.match(autoChartUI,/const sourceNow=usePublicEvidenceClock\(active\)/);
 assert.match(autoChartUI,/load\.data\.expiresAt>sourceNow\?load\.data:null/);
 assert.match(pocketLiveUI,/const sourceNow=usePublicEvidenceClock\(active\)/);
 assert.match(pocketLiveUI,/status\.result\.expiresAt>sourceNow/);
 assert.match(engine,/const sourceNow=usePublicEvidenceClock\(active\)/);
 assert.match(engine,/freshEnginePacket\(load\.packet,sourceNow\)/);
});
test("newest observed VETO state wins; older enter cannot override a later WAIT",()=>{
 const model=readFileSync(new URL("../src/domain/veto-engine-readonly.ts",import.meta.url),"utf8");
 assert.match(model,/const latestPerDirection=new Map/);
 assert.match(model,/if\(!latestPerDirection\.has\(candidate\.direction\)\)/);
 assert.match(model,/trustedRows\.find\(a=>a\.action==="WAIT"\)/);
 assert.match(model,/consensusRow=\[\.\.\.\(rows\.consensus\?\?\[\]\)\]/);
 assert.match(model,/sort\(\(a,b\)=>\(timestampMs\(b\.observed_at\)/);
 assert.doesNotMatch(model,/const consensusRow=\(rows\.consensus\?\?\[\]\)\.find/);
});

test("LIVE handoff applies the chosen asset even when prior handoff reused the same symbol",()=>{
 assert.match(view,/const \[chartJumpRevision,setChartJumpRevision\]=useState\(0\)/);
 assert.match(view,/onChart=\{asset => \{[\s\S]*?setChartSymbol\(asset\);setChartJumpRevision\(x=>x\+1\);navigate\("chart"\);/);
 assert.match(autoChartUI,/selectionRevision=0,active=true/);
 assert.match(autoChartUI,/previousSelection=useRef\(\{symbol:initialSymbol,revision:selectionRevision\}\)/);
 assert.match(autoChartUI,/previousSelection\.current\.revision===selectionRevision/);
 assert.match(autoChartUI,/\[initialSymbol,selectionRevision\]/);
});

test("Chart to AI handoff revives the selected asset even when the same question was shown before",()=>{
 assert.match(view,/const \[aiHandoffId,setAiHandoffId\]=useState\(0\)/);
 assert.match(view,/setAiHandoffId\(id=>id\+1\)/);
 assert.match(view,/initialQuestionRevision=\{aiHandoffId\}/);
 assert.match(sourceAi,/initialQuestionRevision=0/);
 assert.match(sourceAi,/\[initialQuestion,initialQuestionRevision\]/);
 assert.doesNotMatch(view,/\/ 26\.10/);
});

test("Shared VETO logo and distinct Telegram access labeling",()=>{
 assert.match(view,/src="\/veto-mark\.svg" alt="" className="vc-mark__asset"/);
 assert.match(view,/surface === "TELEGRAM" \? <span className="vc-header-mode"/);
 assert.match(view,/surface === "TELEGRAM" \? "VETO INTELLIGENCE" : "VETO COMMAND"/);
 assert.doesNotMatch(webRoute,/veto-visual-2026\.css/);
 assert.match(telegramRoute,/VETO Intelligence — Telegram Mini App/);
});

test("VETO source validity deadline is the earliest required public observation",()=>{
 const now=1_900_000_000_000,ts=n=>new Date(n).toISOString();
 const runtime={worker_id:"w",heartbeat_at:ts(now-10_000),status:"HEALTHY"};
 const state={symbol:"BTC",event_ts:ts(now-13_000),market_state:"READY",
   data_quality_status:"GOOD",data_quality_score:96};
 const safety={symbol:"BTC",event_ts:ts(now-5_000),verdict:"CLEAN",safety_score:100};
 const packet=projectEngineReadOnly("BTC",{
   runtime:[runtime],state:[state],safety:[safety],admission:[],consensus:[]
 },now);
 assert.equal(packet.state,"OBSERVED");
 assert.equal(packet.validUntil,now+2_000);
 assert.equal(freshEnginePacket(packet,now+1_999),true);
 assert.equal(freshEnginePacket(packet,now+2_000),false);
 assert.equal(freshEnginePacket({...packet,validUntil:Number.NaN},now),false);
 assert.equal(freshEnginePacket(null,now),false);
 const noWorker=projectEngineReadOnly("BTC",{
   runtime:null,state:null,safety:null,admission:null,consensus:null
 },now);
 assert.equal(noWorker.state,"OFFLINE");
 assert.equal(noWorker.validUntil,now+25_000);
});

test("VETO AI world claims age out while the user keeps the chat open",()=>{
 assert.match(sourceAi,/worldNow=usePublicEvidenceClock\(active&&intent\.kind==="WORLD"&&!chartQuestionActive,15_000\)/);
 assert.match(sourceAi,/answerWorldQuestion\(question,events,feeds,ru,worldNow\)/);
 assert.match(sourceAi,/\[question,intent\.kind,chartQuestionActive,events,feeds,ru,worldNow\]/);
 const now=1_900_000_000_000;
 const event={id:"quake-1",source:"USGS",category:"earthquake",title:"Example earthquake",
   observedAt:now-7*86_400_000+1_000,magnitude:4.3,sourceUrl:"https://earthquake.usgs.gov/"};
 const feeds=[{source:"USGS",state:"ready"}];
 const fresh=answerWorldQuestion("Какие землетрясения?",[event],feeds,true,now);
 const old=answerWorldQuestion("Какие землетрясения?",[event],feeds,true,now+2_000);
 assert.equal(fresh.evidence.length,1);
 assert.equal(old.evidence.length,0);
});
test("Chart hit testing uses SVG coordinate transform, not approximate CSS pixel scaling",()=>{
 assert.match(autoChartUI,/const matrix=svg\.getScreenCTM\(\)/);
 assert.match(autoChartUI,/const point=svg\.createSVGPoint\(\)/);
 assert.match(autoChartUI,/point\.x=event\.clientX/);
 assert.match(autoChartUI,/point\.y=event\.clientY/);
 assert.match(autoChartUI,/point\.matrixTransform\(matrix\.inverse\(\)\)/);
 assert.doesNotMatch(autoChartUI,/\(event\.clientX-rect\.left\)\/rect\.width\*960/);
});
test("source packet deadline considers displayed admissions and multimodel provenance",()=>{
 const source=readFileSync(new URL("../src/domain/veto-engine-readonly.ts",import.meta.url),"utf8");
 assert.match(source,/ADMISSION_MAX_AGE_MS/);
 assert.match(source,/timestampMs\(admission\.expires_at\)/);
 assert.match(source,/if\(consensusReady\)requiredDeadlines\.push/);
 assert.match(source,/const validUntil=Math\.min\(now\+25_000,\.\.\.requiredDeadlines\)/);
 assert.match(sourceAi,/selectFreshEnginePublication\(null,engine\.packet,symbol\?\?"",clock,"RECEIVED"\)/);
});

test("transformed SVG candle coordinates select only real plotted bars",()=>{
 for(let i=0;i<100;i++){
  const x=45+(i+0.5)*814/100;
  assert.equal(chartCandleIndexAt(x,160,100),i);
 }
 for(const [x,y,n] of [[41,130,100],[870,130,100],[50,21,100],[50,338,100],
  [Number.NaN,80,100],[50,Infinity,100],[50,120,0],[50,120,-1],
  [50,120,251],[50,120,1.5]])
  assert.equal(chartCandleIndexAt(x,y,n),null);
 assert.equal(chartCandleIndexAt(42,22,100),0);
 assert.equal(chartCandleIndexAt(869,337,100),99);
 assert.equal(chartCandleIndexAt(44,100,1),0);
 assert.equal(chartCandleIndexAt(869,100,250),249);
 assert.match(autoChartUI,/chartCandleIndexAt\(px,py,visible\.length\)/);
});

test("Telegram Chart shows an explicit expired evidence state and an accessible retry",()=>{
 assert.match(autoChartUI,/const expired=load\.key===key&&load\.data!==null&&load\.data\.expiresAt<=sourceNow/);
 assert.match(autoChartUI,/const loading=load\.key!==key/);
 assert.match(autoChartUI,/Наблюдения устарели/);
 assert.match(autoChartUI,/Observations expired/);
 assert.match(autoChartUI,/disabled=\{refreshing\} onClick=\{\(\)=>setCycle\(x=>x\+1\)\}/);
 assert.match(autoChartUI,/Retry verified data/);
});
test("Telegram LIVE offers a real 44px retry after source expiry",()=>{
 const liveStyle=readFileSync(new URL("../src/components/mini/veto-pocket-live.css",import.meta.url),"utf8");
 assert.match(pocketLiveUI,/const expired=status\.key===key&&status\.result!==null&&status\.result\.expiresAt<=sourceNow/);
 assert.match(pocketLiveUI,/Observations expired/);
 assert.match(pocketLiveUI,/vc-pocket-live__retry/);
 assert.match(pocketLiveUI,/onClick=\{\(\)=>setRefreshKey\(x=>x\+1\)\}/);
 assert.match(liveStyle,/\.vc-pocket-live__retry/);
 assert.match(liveStyle,/min-height:44px/);
});

test("Telegram home links into actual Eye without mounting an additional globe",()=>{
 const home=view.slice(view.indexOf("function WorldNow("),view.indexOf("function WebSignals("));
 for(const tab of ["chart","live","ai","agent"])assert.ok(home.includes('navigate("'+tab+'")'),tab);
 assert.match(home,/navigate\("eye"\)/);
 assert.match(home,/VETO EYE/);
 assert.doesNotMatch(home,/<VetoWorldEye|WORLD INTELLIGENCE|SOURCES READY/);
 assert.match(view,/tab === "eye" \? <OriginalEye/);
 assert.equal(TELEGRAM_NAV_TABS.filter(x=>x==="eye").length,1);
});

test("ATLAS home separates operational sources from market predictions",()=>{
 const home=view.slice(view.indexOf("function WorldNow("),view.indexOf("function WebSignals("));
 assert.match(home,/className="vc-home-terminal"/);
 assert.match(home,/SOURCE INTELLIGENCE/);
 assert.match(home,/HYPERLIQUID/);
 assert.match(home,/VETO CORE/);
 assert.match(home,/ПО ЗАПРОСУ/);
 assert.match(home,/НЕ ПОДТВЕРЖДЁН/);
 assert.match(home,/navigate\("live"\)/);
 assert.match(home,/Что происходит/);
 assert.match(home,/navigate\("eye"\)/);
 assert.doesNotMatch(home,/<VetoWorldEye|SOURCES READY|WORLD INTELLIGENCE/);
 assert.doesNotMatch(home,/placeOrder\(|executeOrder\(|Math\.random\(/);
});
test("ATLAS mobile and foldable styling provides genuinely responsive evidence layout",()=>{
 assert.match(visualCss,/17 — VETO ATLAS/);
 assert.match(visualCss,/\.vc-home-terminal__body/);
 assert.match(visualCss,/\.vc-home-terminal__health/);
 assert.match(visualCss,/\.vc-home-terminal__open/);
 assert.match(visualCss,/@media\(min-width:700px\)/);
 assert.match(visualCss,/@media\(max-width:520px\)/);
 assert.match(visualCss,/@media\(max-width:355px\)/);
 assert.match(visualCss,/\[hidden\]\{/);
 assert.match(visualCss,/min-height:46px/);
});

test("public candles cannot impersonate a different asset or timeframe",()=>{
 const row={s:"BTC",i:"1h",t:1_900_000_000_000,T:1_900_000_003_599,
  o:"100",h:"110",l:"90",c:"105",v:"5"};
 assert.equal(isExpectedHyperliquidCandle(row,"BTC","1h"),true);
 assert.equal(isExpectedHyperliquidCandle({...row,s:"ETH"},"BTC","1h"),false);
 assert.equal(isExpectedHyperliquidCandle({...row,i:"15m"},"BTC","1h"),false);
 assert.equal(isExpectedHyperliquidCandle({t:row.t,o:row.o},"BTC","1h"),false);
 assert.equal(isExpectedHyperliquidCandle(null,"BTC","1h"),false);
 assert.equal(isExpectedHyperliquidCandle([],"BTC","1h"),false);
 assert.match(autoChartServer,/isExpectedHyperliquidCandle\(r,symbol,interval\)/);
});

test("LIVE and Chart hand off selected assets both directions without trading",()=>{
 assert.match(view,/const \[liveJumpRevision,setLiveJumpRevision\]=useState\(0\)/);
 assert.match(view,/selectionRevision=\{liveJumpRevision\}/);
 assert.match(view,/surface==="TELEGRAM"\?\{onOpenLive:\(asset:string\) => \{/);
 assert.match(view,/setLiveJumpRevision\(x=>x\+1\)/);
 assert.match(view,/navigate\("live"\)/);
 assert.match(pocketLiveUI,/initialSymbol="BTC",selectionRevision=0/);
 assert.match(pocketLiveUI,/lastSelection=useRef\(\{symbol:initialSymbol,revision:selectionRevision\}\)/);
 assert.match(pocketLiveUI,/lastSelection\.current\.revision===selectionRevision/);
 assert.match(pocketLiveUI,/\[initialSymbol,selectionRevision\]/);
 assert.match(autoChartUI,/onOpenLive\?:\(symbol:string\)=>void/);
 assert.match(autoChartUI,/onClick=\{\(\)=>onOpenLive\(symbol\)\}/);
 assert.match(autoChartUI,/className="vc-chart__open-live"/);
 assert.doesNotMatch(pocketLiveUI+autoChartUI,/submitOrder\(|placeOrder\(/);
});

test("evidence CSV exports only fresh source-verified bars and hides future replay candles",()=>{
 const now=2_000_000_000_000,bars=fixtureChart("1h",90,now);
 const packet={symbol:"BTC",interval:"1h",source:"HYPERLIQUID_PUBLIC_CLOSED",
  observedAt:bars.at(-1).at,computedAt:now-1_000,expiresAt:now+35_000,bars};
 const full=createVetoCandleEvidenceCsv(packet,now);
 assert.equal(full.count,90);
 assert.match(full.filename,/VETO_BTC_1h_/);
 assert.equal(full.csv.trim().split("\r\n").length,91);
 assert.match(full.csv,/source,symbol,interval,checked_at_utc,opened_at_utc/);
 const cutoff=bars[60].at,replay=createVetoCandleEvidenceCsv(packet,now,cutoff);
 assert.equal(replay.count,61);
 assert.equal(replay.csv.trim().split("\r\n").length,62);
 assert.equal(createVetoCandleEvidenceCsv(packet,now,cutoff+1),null);
 assert.equal(createVetoCandleEvidenceCsv(packet,now,bars[12].at),null);
 assert.equal(createVetoCandleEvidenceCsv({...packet,expiresAt:now},now),null);
 assert.equal(createVetoCandleEvidenceCsv({...packet,symbol:"=HYPERLINK('x')"},now),null);
 assert.equal(createVetoCandleEvidenceCsv({...packet,bars:bars.filter((_,i)=>i!==25)},now),null);
 assert.equal(createVetoCandleEvidenceCsv({...packet,bars:bars.map((b,i)=>i===5?{...b,open:NaN}:b)},now),null);
 assert.match(autoChartUI,/createVetoCandleEvidenceCsv\(data,Date\.now\(\)/);
 assert.match(autoChartUI,/replayAt!==null\?analysis\.at:undefined/);
 assert.match(autoChartUI,/className="vc-chart__export"/);
 assert.match(autoChartUI,/URL\.revokeObjectURL\(url\)/);
});

test("Chart research handoff is source-bound, expires and never authorizes an order",()=>{
 const now=2_000_000_000_000,bars=fixtureChart("1h",90,now);
 const analysis=analyzeAutoChart(bars);
 assert.ok(analysis);
 const item={symbol:"BTC",interval:"1h",source:"HYPERLIQUID_PUBLIC_CLOSED",
   computedAt:now-1_000,expiresAt:now+34_000,analysis};
 assert.equal(freshVetoChartAiHandoff(item,now,"BTC"),true);
 assert.equal(freshVetoChartAiHandoff(item,now+34_000,"BTC"),false);
 assert.equal(freshVetoChartAiHandoff(item,now,"ETH"),false);
 assert.equal(freshVetoChartAiHandoff({...item,source:"UNKNOWN"},now,"BTC"),false);
 assert.equal(freshVetoChartAiHandoff({...item,computedAt:now+12_000},now,"BTC"),false);
 assert.equal(freshVetoChartAiHandoff({...item,analysis:{...analysis,latest:NaN}},now,"BTC"),false);
 assert.equal(freshVetoChartAiHandoff({...item,analysis:{...analysis,ema20:[1]}},now,"BTC"),false);
 assert.equal(freshVetoChartAiHandoff({...item,analysis:{...analysis,rsi14:101}},now,"BTC"),false);
 assert.equal(freshVetoChartAiHandoff({...item,analysis:{...analysis,atr14:-1}},now,"BTC"),false);
 assert.equal(freshVetoChartAiHandoff({...item,analysis:{...analysis,at:analysis.at+1}},now,"BTC"),false);
 assert.equal(freshVetoChartAiHandoff({...item,analysis:{...analysis,trend:"UNKNOWN"}},now,"BTC"),false);
 assert.equal(freshVetoChartAiHandoff(null,now,"BTC"),false);
 assert.match(view,/const \[aiChartEvidence,setAiChartEvidence\]=useState<VetoChartAiHandoff\|null>\(null\)/);
 assert.match(view,/setAiChartEvidence\(chartEvidence\?\?null\)/);
 assert.match(view,/initialChartEvidence=\{aiChartEvidence\}/);
 assert.match(autoChartUI,/source:"HYPERLIQUID_PUBLIC_CLOSED"/);
 assert.match(autoChartUI,/computedAt:data\.computedAt,expiresAt:data\.expiresAt,analysis/);
 assert.match(sourceAi,/freshVetoChartAiHandoff\(initialChartEvidence,clock,symbol\)/);
 assert.match(sourceAi,/className="vc-ai-chart-evidence"/);
 assert.match(sourceAi,/explainVetoChart\("EMA тренд"/);
 assert.match(sourceAi,/explainVetoChart\("RSI ATR"/);
 assert.match(sourceAi,/Chart.*Core|VETO Core/);
 assert.doesNotMatch(sourceAi,/submitOrder\(|placeOrder\(/);
});

test("Chart-only AI never polls original Core while its independent clock expires evidence",()=>{
 assert.match(sourceAi,/const chartQuestionActive=Boolean\(chartContextOpen&&initialChartEvidence&&question/);
 assert.match(sourceAi,/isChartEvidenceQuestion\(question,initialChartEvidence\.symbol\)/);
 assert.match(sourceAi,/if\(!active\|\|!symbol\|\|chartQuestionActive\)return/);
 assert.match(sourceAi,/const clock=usePublicEvidenceClock\(active&&Boolean\(symbol\)\)/);
 assert.match(sourceAi,/chartQuestionActive\?\s*chartEvidence\?/);
 assert.match(sourceAi,/freshVetoChartAiHandoff\(initialChartEvidence,clock,symbol\)/);
 assert.doesNotMatch(sourceAi,/window\.setInterval\(\(\)=>setClock/);
 assert.doesNotMatch(sourceAi,/setClock\(Date\.now\(\)\)/);
});

test("expired Chart evidence has an accessible return-to-asset action in VETO AI",()=>{
 assert.match(view,/onOpenChart=\{asset=>\{/);
 assert.match(view,/setChartSymbol\(asset\);setChartJumpRevision\(x=>x\+1\);navigate\("chart"\)/);
 assert.match(sourceAi,/onOpenChart\?:\(symbol:string\)=>void/);
 assert.match(sourceAi,/onClick=\{\(\)=>onOpenChart\(symbol\)\}/);
 assert.match(sourceAi,/className="vc-ai-chart-expired__refresh"/);
 assert.match(visualCss,/\.vc-ai-chart-expired__refresh/);
 assert.match(visualCss,/min-height:44px/);
});

test("Chart AI follow-up questions stay on selected verified snapshot, Core requires explicit opt-in",()=>{
 assert.match(sourceAi,/const \[chartContextOpen,setChartContextOpen\]=useState\(false\)/);
 assert.match(sourceAi,/setChartContextOpen\(Boolean\(initialChartEvidence\)\)/);
 assert.match(sourceAi,/chartQuestionActive=Boolean\(chartContextOpen&&initialChartEvidence&&question/);
 assert.match(sourceAi,/if\(!active\|\|!symbol\|\|chartQuestionActive\)return/);
 assert.match(sourceAi,/const chartResponse=chartEvidence\?/);
 assert.match(sourceAi,/explainVetoChart\(question,chartEvidence\.analysis/);
 assert.match(sourceAi,/vc-ai-chart-evidence__questions/);
 assert.match(sourceAi,/поддержка сопротивление/);
 assert.match(sourceAi,/Fibonacci/);
 assert.match(sourceAi,/setQuestion\(chartEvidence\.symbol\+" · "\+prompt\)/);
 assert.match(sourceAi,/className="vc-ai-chart-evidence__core"/);
 assert.match(sourceAi,/onClick=\{\(\)=>\{\s*setChartContextOpen\(false\);[\s\S]*?setQuestion\(ru/);
 assert.match(sourceAi,/symbol&&!chartQuestionActive\?<button/);
 assert.match(sourceAi,/setChartContextOpen\(false\);setQuestion\(q\)/);
 assert.match(visualCss,/\.vc-ai-chart-evidence__questions button/);
});

test("chart AI keeps technical follow-ups on selected instrument and routes unrelated questions",()=>{
 for(const q of ["EMA","А RSI?","ATR","Fibonacci","поддержка и сопротивление","уровни","Свечи","trend BTC","BTC · RSI ATR","BTC · источники","BTC · source","история свечей"])
  assert.equal(isChartEvidenceQuestion(q,"BTC"),true,q);
 for(const q of ["", "Работает ли VETO Core?", "Какие землетрясения сейчас?",
  "Что VETO говорит по BTC?","RSI ETH","EMA SOL","BTC и ETH RSI","Купить BTC","BTC новости"])
  assert.equal(isChartEvidenceQuestion(q,"BTC"),false,q);
 assert.equal(isChartEvidenceQuestion("RSI","UNKNOWN"),false);
 assert.match(sourceAi,/const symbol=chartQuestionActive\?initialChartEvidence!\.symbol:/);
 assert.match(sourceAi,/const keepChart=Boolean\(chartContextOpen&&initialChartEvidence&&/);
 assert.match(sourceAi,/isChartEvidenceQuestion\(next,initialChartEvidence\.symbol\)/);
 assert.match(sourceAi,/setChartContextOpen\(keepChart\)/);
 assert.match(sourceAi,/className="vc-ai-chart-expired" role="status"/);
 assert.doesNotMatch(sourceAi,/<p className="vc-ai-chart-expired"/);
});

test("Chart follow-ups cannot accidentally start NASA/USGS and switching to Core keeps the selected symbol",()=>{
 assert.match(sourceAi,/useWorldEvents\(Boolean\(active&&question&&intent\.kind==="WORLD"&&!chartQuestionActive\)\)/);
 assert.match(sourceAi,/worldNow=usePublicEvidenceClock\(active&&intent\.kind==="WORLD"&&!chartQuestionActive,15_000\)/);
 assert.match(sourceAi,/question&&intent\.kind==="WORLD"&&!chartQuestionActive\?/);
 assert.match(sourceAi,/\[question,intent\.kind,chartQuestionActive,events,feeds,ru,worldNow\]/);
 assert.match(sourceAi,/intent\.kind==="WORLD" && !chartQuestionActive && Boolean\(question\)/);
 assert.match(sourceAi,/setChartContextOpen\(false\);\s*if\(initialChartEvidence\)setQuestion\(ru/);
 assert.match(sourceAi,/VETO Core говорит по /);
 assert.match(sourceAi,/What is VETO Core reporting for /);
});

test("Telegram keyboard occlusion only hides bottom tabs when an editable field is obstructed",()=>{
 const baseline={editing:true,layoutHeight:800,visualHeight:800,offsetTop:0,baselineHeight:800};
 assert.equal(isMiniKeyboardOccluding(baseline),false);
 assert.equal(isMiniKeyboardOccluding({...baseline,visualHeight:520}),true); // iOS visualViewport
 assert.equal(isMiniKeyboardOccluding({...baseline,layoutHeight:500,visualHeight:500}),true); // Android resize
 assert.equal(isMiniKeyboardOccluding({...baseline,visualHeight:735}),false); // browser chrome
 assert.equal(isMiniKeyboardOccluding({...baseline,visualHeight:520,editing:false}),false); // no input focus
 assert.equal(isMiniKeyboardOccluding({...baseline,visualHeight:520,offsetTop:-1}),false);
 assert.equal(isMiniKeyboardOccluding({...baseline,visualHeight:NaN}),false);
 assert.equal(isMiniKeyboardOccluding({...baseline,baselineHeight:0}),false);
 assert.equal(isMiniKeyboardOccluding({...baseline,layoutHeight:450,visualHeight:270,baselineHeight:450}),true); // landscape
 assert.match(view,/window\.visualViewport\?\.addEventListener\("resize",measure\)/);
 assert.match(view,/document\.addEventListener\("focusin",measure\)/);
 assert.match(view,/window\.visualViewport\?\.removeEventListener\("resize",measure\)/);
 assert.match(view,/data-keyboard-open=\{keyboardOpen \? "true" : "false"\}/);
 assert.match(responsiveCss,/data-keyboard-open="true"\] \.vc-nav/);
 assert.match(responsiveCss,/data-keyboard-open="true"\] \.vc-ai-form/);
});
test("Fold and tablet rail are isolated to Telegram, leaving the original web surface untouched",()=>{
 assert.match(telegramRoute,/veto-mini-responsive\.css/);
 assert.doesNotMatch(webRoute,/veto-mini-responsive\.css/);
 assert.match(responsiveCss,/@media \(min-width:700px\)/);
 assert.match(responsiveCss,/\.vc-frame\{[\s\S]*?padding-left:98px/);
 assert.match(responsiveCss,/\.vc-nav\{[\s\S]*?flex-direction:column/);
 assert.match(responsiveCss,/@media \(min-width:700px\) and \(max-height:550px\)/);
 assert.match(responsiveCss,/prefers-reduced-motion:reduce/);
 assert.doesNotMatch(responsiveCss,/\bsubmitOrder\b|\bplaceOrder\b|\binitDataUnsafe\b|\bservice_role\b/);
});

test("manual asset selection stays in the shared Telegram research session across tab switches",()=>{
 assert.match(view,/active=\{tab === "live"\} onSymbolChange=\{setChartSymbol\} onChart=/);
 assert.match(view,/surface==="TELEGRAM"\?\{onOpenLive:[\s\S]*?,onSymbolChange:setChartSymbol\}:\{\}\)/);
 assert.match(pocketLiveUI,/onSymbolChange\?:\(symbol:string\)=>void/);
 assert.match(autoChartUI,/onSymbolChange\?:\(symbol:string\)=>void/);
 assert.match(pocketLiveUI,/onSymbolChange\?\.\(next\)/);
 assert.match(autoChartUI,/onSymbolChange\?\.\(next\)/);
 assert.match(pocketLiveUI,/AUTO_CHART_SYMBOLS\.some\(s=>s===next\)/);
 assert.match(autoChartUI,/AUTO_CHART_SYMBOLS\.some\(s=>s===next\)/);
 assert.match(autoChartUI,/setReplayAt\(null\);onSymbolChange\?\.\(next\)/);
 assert.match(view,/setChartJumpRevision\(x=>x\+1\);navigate\("chart"\)/);
 assert.match(view,/setLiveJumpRevision\(x=>x\+1\);navigate\("live"\)/);
 assert.doesNotMatch(view,/submitOrder\(|placeOrder\(/);
});

test("mobile chart scrub mode is opt-in, source-bound and reversible",()=>{
 assert.match(autoChartUI,/const \[scrubMode,setScrubMode\]=useState\(false\)/);
 assert.match(autoChartUI,/const activePointer=useRef<number\|null>\(null\)/);
 assert.match(autoChartUI,/style=\{\{touchAction:scrubMode\?"none":"auto"\}\}/);
 assert.match(autoChartUI,/onPointerDown=\{event=>\{/);
 assert.match(autoChartUI,/if\(!scrubMode\|\|!event\.isPrimary\)return/);
 assert.match(autoChartUI,/activePointer\.current=event\.pointerId/);
 assert.match(autoChartUI,/onPointerMove=\{event=>\{/);
 assert.match(autoChartUI,/activePointer\.current!==event\.pointerId/);
 assert.match(autoChartUI,/onPointerCancel=\{event=>\{/);
 assert.match(autoChartUI,/onPointerUp=\{event=>\{/);
 assert.match(autoChartUI,/inspectPointer\(event\.currentTarget,event\.clientX,event\.clientY\)/);
 assert.match(autoChartUI,/const matrix=svg\.getScreenCTM\(\)/);
 assert.match(autoChartUI,/chartCandleIndexAt\(px,py,visible\.length\)/);
 assert.match(autoChartUI,/setSelectedAt\(previous=>previous===bar\.at\?previous:bar\.at\)/);
 assert.match(autoChartUI,/aria-pressed=\{scrubMode\}/);
 assert.match(autoChartUI,/setScrubMode\(value=>!value\)/);
 assert.match(autoChartUI,/onClick=\{\(\)=>setSelectedAt\(last\.at\)\}/);
 assert.match(autoChartUI,/disabled=\{selectedAt===last\.at\}/);
 assert.match(autoChartUI,/className="vc-chart__inspect-hint"/);
 assert.match(responsiveCss,/\.vc-chart__scrub-toggle\[aria-pressed="true"\]/);
 assert.match(responsiveCss,/\.vc-chart__inspect-actions button:focus-visible/);
 assert.match(responsiveCss,/min-height:44px/);
 assert.doesNotMatch(autoChartUI,/submitOrder\(|placeOrder\(|executeOrder\(/);
});
test("Telegram focus without keyboard no longer hides rail or mobile navigation",()=>{
 assert.doesNotMatch(visualCss,/:has\(\.vc-ai-form input:focus\) \.vc-nav/);
 assert.match(view,/data-keyboard-open=\{keyboardOpen \? "true" : "false"\}/);
 assert.match(responsiveCss,/data-keyboard-open="true"\] \.vc-nav/);
 assert.match(responsiveCss,/@media \(max-width:699px\)/);
 assert.match(responsiveCss,/@media \(min-width:700px\)/);
 assert.doesNotMatch(webRoute,/veto-mini-responsive\.css/);
});

test("Source AI clears only its local question and does not mislabel asset requests as world intelligence",()=>{
 assert.match(sourceAi,/intent\.kind==="NEEDS_ASSET"\?"VETO AI \/ ASSET NEEDED"/);
 assert.match(sourceAi,/className="vc-ai-session-tools"/);
 assert.match(sourceAi,/aria-label=\{words\(ru,"Начать новый вопрос","Start a new question"\)\}/);
 assert.match(sourceAi,/setInput\(""\);setQuestion\(""\);setChartContextOpen\(false\)/);
 assert.match(sourceAi,/enterKeyHint="send" autoComplete="off"/);
 assert.match(responsiveCss,/\.vc-ai-session-tools button/);
 assert.match(responsiveCss,/\.vc-ai-session-tools button:focus-visible/);
 assert.doesNotMatch(sourceAi,/localStorage|sessionStorage|initDataUnsafe|submitOrder\(/);
});


test("Telegram notebook is a real client-only workspace, not an activated execution agent",()=>{
 assert.equal(commandFeatureEnabled("TELEGRAM","PAPER_AGENT"),false);
 assert.equal(commandFeatureEnabled("TELEGRAM","LIVE_ORDERS"),false);
 assert.match(view,/const VetoResearchNotebook = lazy\(async/);
 assert.match(view,/import\("\.\/veto-research-notebook"\)/);
 assert.match(view,/surface === "TELEGRAM" \? <VetoMiniBoundary/);
 assert.match(view,/<VetoResearchNotebook ru=\{ru\} currentSymbol=\{currentSymbol\}\/>/);
 assert.match(view,/const \[agentVisited, setAgentVisited\] = useState\(false\)/);
 assert.match(view,/if \(next === "agent"\) setAgentVisited\(true\)/);
 assert.match(view,/tab === "agent" \|\| agentVisited \? <div hidden=\{tab !== "agent"\}>/);
 assert.match(view,/<h3>LOCKED<\/h3>/);
 assert.match(researchNotebook,/const MAX_NOTES=12/);
 assert.match(researchNotebook,/const \[records,setRecords\]=useState<Observation\[\]>\(\[\]\)/);
 assert.match(researchNotebook,/note\.trim\(\)\.slice\(0,300\)/);
 assert.match(researchNotebook,/topic==="CHART"\?currentSymbol:"—"/);
 assert.match(researchNotebook,/setRecords\(prev=>prev\.filter\(x=>x\.id!==record\.id\)\)/);
 assert.match(researchNotebook,/setRecords\(\[\]\)/);
 assert.match(researchNotebook,/личная заметка/);
 assert.match(researchNotebook,/после перезагрузки/);
 assert.match(researchNotebookCss,/font-size:16px/);
 assert.doesNotMatch(researchNotebook,/fetch\(|localStorage|sessionStorage|submitOrder\(|placeOrder\(|initDataUnsafe/);
});

test("Web-only paper scenario lab reuses original VETO Risk Desk, never brokers or fabricated PnL",()=>{
 assert.equal(commandFeatureEnabled("WEB","LIVE_ORDERS"),false);
 assert.match(view,/const VetoPaperScenarioLab = lazy\(async/);
 assert.match(view,/import\("\.\/veto-paper-scenario-lab"\)/);
 assert.match(view,/<VetoPaperScenarioLab ru=\{ru\}\/>/);
 assert.match(view,/surface === "TELEGRAM" \? <VetoMiniBoundary[\s\S]*?:\s*<><VetoMiniBoundary/);
 assert.match(view,/href="\/paper-trading"/);
 assert.match(paperScenarioLab,/sizeCommandManualTrade\(assumptions\)/);
 assert.match(paperScenarioLab,/const MAX_SCENARIOS=8/);
 assert.match(paperScenarioLab,/const \[journal,setJournal\]=useState<Scenario\[\]>\(\[\]\)/);
 assert.match(paperScenarioLab,/onClick=\{save\}/);
 assert.match(paperScenarioLab,/setJournal\(\[\]\)/);
 assert.match(paperScenarioLab,/не бэктест/);
 assert.match(paperScenarioLab,/not realized performance/);
 assert.match(paperScenarioLab,/risk\.trim\(\)|risk:parse\(risk\)|budgetPct:parse\(risk\)/);
 assert.match(paperScenarioLabCss,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(paperScenarioLabCss,/@media\(max-width:430px\)/);
 assert.doesNotMatch(paperScenarioLab,/getVetoAutoChart|fetch\(|localStorage|sessionStorage|placeOrder\(|submitOrder\(|exchangeClient|initDataUnsafe/);
 const hypothetical=sizeCommandManualTrade({
   symbol:"BTC",side:"LONG",entry:100,stop:95,target:110,
   equityUsd:1000,budgetPct:1,roundTripCostPct:.2,leverageCap:1,
 });
 assert.ok(hypothetical);
 assert.equal(hypothetical.status,"HYPOTHETICAL_REVIEW");
 assert.ok(hypothetical.notionalUsd>0);
 assert.ok(hypothetical.worstStopLossUsd>0);
 assert.equal(hypothetical.budgetExceeded,false);
});

test("Source AI provenance labels never upgrade stale or missing evidence to verified",()=>{
 assert.match(sourceAi,/const sourceStatus=chartQuestionActive\?/);
 assert.match(sourceAi,/chartEvidence\?/);
 assert.match(sourceAi,/currentPacket\?/);
 assert.match(sourceAi,/engine\.busy\?/);
 assert.match(sourceAi,/refreshing\?/);
 assert.match(sourceAi,/result\?\.evidence\.length/);
 assert.match(sourceAi,/Core недоступен или источник устарел/);
 assert.match(sourceAi,/Публичные источники недоступны/);
 assert.match(sourceAi,/className="vc-ai-source-state" role="status"/);
 assert.match(responsiveCss,/\.vc-ai-source-state/);
 assert.doesNotMatch(sourceAi,/sourceStatus\s*=\s*["']ONLINE/);
});
test("Research laboratory is primary and autonomous execution stays secondary and locked",()=>{
 const labIndex=view.indexOf('kicker="VETO / RESEARCH LAB"');
 const toolIndex=view.indexOf('<VetoResearchNotebook ru={ru} currentSymbol={currentSymbol}/>');
 const lockIndex=view.indexOf('<h3>LOCKED</h3>',labIndex);
 assert.ok(labIndex>=0 && toolIndex>labIndex && lockIndex>toolIndex);
 assert.match(view,/className="vc-agent-card vc-agent-card--compact"/);
 assert.match(view,/Дневник наблюдений · исполнение отключено/);
 assert.match(responsiveCss,/\.vc-agent-card--compact/);
 assert.match(view,/const \[agentVisited, setAgentVisited\] = useState\(false\)/);
 assert.match(view,/if\(previous==="agent"\)setAgentVisited\(true\)/);
 assert.equal(commandFeatureEnabled("TELEGRAM","LIVE_ORDERS"),false);
 assert.equal(commandFeatureEnabled("WEB","LIVE_ORDERS"),false);
});


test("web Paper Scenario Lab compares only saved assumptions and safely exports them",()=>{
 assert.match(paperScenarioLab,/serializePaperScenariosCsv\(journal\)/);
 assert.match(paperScenarioLab,/const csv=serializePaperScenariosCsv\(journal\)/);
 assert.match(paperScenarioLab,/if\(!csv\)\{setExportError\(true\);return;\}/);
 assert.match(paperScenarioLab,/new Blob\(\["\\uFEFF",csv\]/);
 assert.match(paperScenarioLab,/URL\.createObjectURL\(/);
 assert.match(paperScenarioLab,/URL\.revokeObjectURL\(url\)/);
 assert.match(paperScenarioLab,/VETO_PAPER_hypothetical_scenarios\.csv/);
 assert.match(paperScenarioLab,/className="vc-paper-lab__comparison" role="region" tabIndex=\{0\}/);
 assert.match(paperScenarioLab,/<caption>\{say\(ru,"Сравнение предположений, не результатов сделок"/);
 assert.match(paperScenarioLab,/journal\.length>1/);
 assert.match(paperScenarioLab,/item\.result\.modeledLossPctEquity\.toFixed\(2\)/);
 assert.match(paperScenarioLab,/item\.result\.rrAfterAssumedCosts/);
 assert.match(paperScenarioLab,/className="vc-paper-lab__export-error" role="alert"/);
 assert.match(paperScenarioLabCss,/\.vc-paper-lab__comparison/);
 assert.match(paperScenarioLabCss,/overflow-x:auto/);
 assert.doesNotMatch(paperScenarioLab,/getVetoAutoChart|fetch\(|placeOrder\(|submitOrder\(|localStorage|sessionStorage/);
});


test("research notebook and paper lab keep distinct IDs under rapid actions",()=>{
 assert.match(researchNotebook,/import \{ useRef, useState \} from "react"/);
 assert.match(researchNotebook,/const nextId=useRef\(1\)/);
 assert.match(researchNotebook,/const id=nextId\.current\+\+/);
 assert.match(researchNotebook,/setRecords\(prev=>prev\.length>=MAX_NOTES\?prev:/);
 assert.match(paperScenarioLab,/import \{ useMemo, useRef, useState \} from "react"/);
 assert.match(paperScenarioLab,/const nextId=useRef\(1\)/);
 assert.match(paperScenarioLab,/const id=allocatePaperScenarioId\(journal,nextId\.current\)/);
 assert.match(paperScenarioLab,/setJournal\(prev=>prev\.length>=MAX_SCENARIOS\?prev:/);
 assert.doesNotMatch(paperScenarioLab,/setNextId\(x=>x\+1\)/);
 assert.doesNotMatch(researchNotebook,/setNextId\(id=>id\+1\)/);
});
test("Paper Scenario export checks canonical calculations and releases temporary objects on failure",()=>{
 const exporter=readFileSync(new URL("../src/domain/veto-paper-scenario-export.ts",import.meta.url),"utf8");
 assert.match(exporter,/sizeCommandManualTrade\(a\)/);
 assert.match(exporter,/r\[field as keyof CommandSizingPreview\]!==verified\[field as keyof CommandSizingPreview\]/);
 assert.match(exporter,/r\.budgetExceeded!==verified\.budgetExceeded/);
 assert.match(exporter,/r\.limitedBy!==verified\.limitedBy/);
 assert.match(paperScenarioLab,/let url:string\|null=null/);
 assert.match(paperScenarioLab,/let link:HTMLAnchorElement\|null=null/);
 assert.match(paperScenarioLab,/URL\.revokeObjectURL\(url\)/);
 assert.match(paperScenarioLab,/link\?\.remove\(\)/);
 assert.match(paperScenarioLab,/SHORT_LOSSES_CAN_EXCEED_STOP_ESTIMATE/);
 assert.match(paperScenarioLab,/CSV скачивается лишь по вашему нажатию/);
 assert.doesNotMatch(exporter,/fetch\(|getVetoAutoChart|placeOrder\(|submitOrder\(|localStorage/);
});


test("WEB Paper Scenario Lab restores only a user-selected validated local CSV",()=>{
 const csvModule=readFileSync(new URL("../src/domain/veto-paper-scenario-export.ts",import.meta.url),"utf8");
 assert.match(csvModule,/export function parsePaperScenariosCsv\(/);
 assert.match(csvModule,/input\.length>32_768/);
 assert.match(csvModule,/lines\.length<2\|\|lines\.length>9/);
 assert.match(csvModule,/lines\[0\]!==COLUMNS\.join\(","\)/);
 assert.match(csvModule,/cols\[0\]!=="HYPOTHETICAL_NOT_EXECUTED"/);
 assert.match(csvModule,/const calculated=sizeCommandManualTrade\(assumptions\)/);
 assert.match(csvModule,/calculated\.netTargetGainUsd!==netTargetGainUsd/);
 assert.match(csvModule,/serializePaperScenariosCsv\(entries\)\?entries:null/);
 assert.match(paperScenarioLab,/parsePaperScenariosCsv\(await file\.text\(\)\)/);
 assert.match(paperScenarioLab,/file\.size<=0\|\|file\.size>32_768/);
 assert.match(paperScenarioLab,/type="file" accept="\.csv,text\/csv" hidden/);
 assert.match(paperScenarioLab,/onClick=\{\(\)=>fileInput\.current\?\.click\(\)\}/);
 assert.match(paperScenarioLab,/if\(journalRef\.current\.length>0 && !window\.confirm/);
 assert.match(paperScenarioLab,/setJournal\(rows\)/);
 assert.match(paperScenarioLab,/nextId\.current=highestId===MAX_PAPER_SCENARIO_ID\?1:highestId\+1/);
 assert.match(paperScenarioLab,/Импорт отклонён: файл повреждён/);
 assert.match(paperScenarioLab,/Восстановлено сценариев/);
 assert.match(paperScenarioLabCss,/\.vc-paper-lab__import-success/);
 assert.doesNotMatch(paperScenarioLab,/fetch\(|FormData|submitOrder\(|placeOrder\(|sessionStorage|localStorage/);
});


test("Paper Lab reuses saved assumptions non-destructively and bounds client ID generation",()=>{
 const exporter=readFileSync(new URL("../src/domain/veto-paper-scenario-export.ts",import.meta.url),"utf8");
 assert.match(exporter,/MAX_PAPER_SCENARIO_ID=1_000_000/);
 assert.match(exporter,/item\.id>MAX_PAPER_SCENARIO_ID/);
 assert.match(exporter,/id>MAX_PAPER_SCENARIO_ID/);
 assert.match(paperScenarioLab,/const loadScenario=\(scenario:Scenario\)=>/);
 assert.match(paperScenarioLab,/setSymbol\(a\.symbol\);setSide\(a\.side\);setEntry\(String\(a\.entry\)\)/);
 assert.match(paperScenarioLab,/setStop\(String\(a\.stop\)\);setTarget\(String\(a\.target\)\)/);
 assert.match(paperScenarioLab,/setCost\(String\(a\.roundTripCostPct\)\);setLeverage\(String\(a\.leverageCap\)\)/);
 assert.match(paperScenarioLab,/loadScenario\(item\)/);
 assert.match(paperScenarioLab,/allocatePaperScenarioId\(journal,nextId\.current\)===null/);
 assert.match(paperScenarioLab,/const request=\+\+importRequest\.current/);
 assert.match(paperScenarioLab,/useEffect\(\(\)=>\(\)=>\{importRequest\.current\+\+;\},\[\]\)/);
 assert.match(paperScenarioLab,/if\(request!==importRequest\.current\)return/);
 assert.match(paperScenarioLab,/if\(journalRef\.current\.length>0 && !window\.confirm/);
 assert.match(paperScenarioLabCss,/\.vc-paper-lab__record-actions/);
 assert.match(paperScenarioLabCss,/\.vc-paper-lab__load/);
 assert.doesNotMatch(paperScenarioLab,/submitOrder\(|placeOrder\(|fetch\(|localStorage|sessionStorage/);
});


test("Paper saved-scenario allocator rotates safely after imported maximum IDs",()=>{
 const model=readFileSync(new URL("../src/domain/veto-paper-scenario-export.ts",import.meta.url),"utf8");
 assert.match(model,/export function allocatePaperScenarioId\(/);
 assert.match(model,/const seen=new Set<number>\(\)/);
 assert.match(model,/candidate===MAX_PAPER_SCENARIO_ID\?1:candidate\+1/);
 assert.match(model,/if\(seen\.size>=8\)return null/);
 assert.match(paperScenarioLab,/const id=allocatePaperScenarioId\(journal,nextId\.current\)/);
 assert.match(paperScenarioLab,/nextId\.current=id===MAX_PAPER_SCENARIO_ID\?1:id\+1/);
 assert.match(paperScenarioLab,/disabled=\{journal\.length>=MAX_SCENARIOS\|\|allocatePaperScenarioId\(journal,nextId\.current\)===null\}/);
 assert.doesNotMatch(paperScenarioLab,/nextId\.current>MAX_PAPER_SCENARIO_ID/);
});


test("Command Desk Home reuses the real public candle reader, and never invents decision status",()=>{
 const home=view.slice(view.indexOf("function WorldNow("),view.indexOf("function WebSignals("));
 const src=readFileSync(new URL("../src/components/mini/veto-home-snapshot.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../src/components/mini/veto-home-snapshot.css",import.meta.url),"utf8");
 assert.match(view,/const VetoHomeSnapshot = lazy\(/);
 assert.match(view,/import\("\.\/veto-home-snapshot"\)/);
 assert.match(home,/<VetoHomeSnapshot ru=\{ru\} symbol=\{symbol\} onSymbolChange=\{onSymbolChange\} onChart=\{onChart\} onLive=\{onLive\}\/>/);
 assert.match(src,/getVetoAutoChart\(\{ data: \{ symbol, interval \} \}\)/);
 assert.match(src,/selectHomeMarketEvidence\(/);
 assert.match(src,/"TRANSPORT_ERROR"/);
 assert.match(src,/"RECEIVED"/);
 assert.match(src,/getVetoAutoChart\(/);
 assert.match(src,/usePublicEvidenceClock\(true\)/);
 assert.match(src,/window\.setInterval\(refresh, 35_000\)/);
 assert.match(src,/document\.visibilityState === "visible"/);
 assert.match(src,/document\.addEventListener\("visibilitychange", refresh\)/);
 assert.match(src,/window\.clearInterval\(timer\)/);
 assert.match(src,/if \(canceled\) return/);
 assert.match(src,/last\.closedAt/);
 assert.match(src,/result\.analysis\.rsi14/);
 assert.match(src,/result\.analysis\.bands\.length/);
 assert.match(src,/onChart\(symbol\)/);
 assert.match(src,/onLive\(symbol\)/);
 assert.match(src,/onSymbolChange\(asset\)/);
 assert.match(src,/symbol === asset/);
 assert.match(view,/symbol=\{chartSymbol\} onSymbolChange=\{setChartSymbol\}/);
 assert.match(home,/<VetoHomeSnapshot/);
 assert.ok(home.indexOf("vc-home--command__market")<home.indexOf("vc-home-hero--command"),"verified market first");
 assert.match(css,/vc-home-snapshot__watchlist/);
 assert.doesNotMatch(src,/Math\.random|ENTER_LONG|ENTER_SHORT|executeOrder|placeOrder|VETO CORE READY/);
 for(const token of [".vc-home-snapshot__metrics",".vc-home-snapshot__controls","@media(max-width:390px)","focus-visible"])
   assert.ok(css.includes(token),token);
});

test("Command Desk retains single original WebGL Eye, source-specific symbol handoff and mobile navigation",()=>{
 const home=view.slice(view.indexOf("function WorldNow("),view.indexOf("function WebSignals("));
 assert.match(home,/onClick=\{\(\) => navigate\("eye"\)\}/);
 assert.doesNotMatch(home,/<VetoWorldEye/);
 assert.match(view,/const VetoWorldEye = lazy\(/);
 assert.match(view,/import\("@\/components\/world\/veto-world-eye"\)/);
 assert.match(view,/<VetoWorldEye ru=\{ru\}/);
 assert.match(view,/setChartSymbol\(asset\);setChartJumpRevision\(x=>x\+1\);navigate\("chart"\)/);
 assert.match(view,/setChartSymbol\(asset\);setLiveJumpRevision\(x=>x\+1\);navigate\("live"\)/);
 assert.match(view,/TELEGRAM_NAV_TABS/);
 assert.match(visualCss,/Command Desk homepage/);
 assert.match(visualCss,/\.vc-home--command__market/);
 assert.match(visualCss,/@media\(min-width:700px\)/);
});


test("VETO AutoCharts defaults to explainable Fibonacci and offers a direct evidence jump",()=>{
 const source=readFileSync(new URL("../src/components/mini/veto-auto-chart.tsx",import.meta.url),"utf8");
 const style=readFileSync(new URL("../src/components/mini/veto-auto-chart.css",import.meta.url),"utf8");
 assert.match(source,/useState<Overlay\[\]>\(\["EMA","ZONES","FIB","TREND","RSI"\]\)/);
 assert.match(source,/const evidenceRef=useRef<HTMLDivElement\|null>\(null\)/);
 assert.match(source,/evidenceRef\.current\?\.scrollIntoView/);
 assert.match(source,/Почему VETO нарисовал эти линии/);
 assert.match(source,/<VetoAutoChartEvidence key=\{key\+"\/"\+analysis\.at\}/);
 assert.match(style,/\.vc-chart__why-lines/);
 assert.match(style,/\.vc-chart__proof-anchor/);
 assert.doesNotMatch(source,/Math\.random|fakeCandles|executeOrder\(|placeOrder\(/);
});


test("Command Desk keeps still-fresh evidence during source rechecks but never carries stale or wrong-asset packets",()=>{
 const src=readFileSync(new URL("../src/components/mini/veto-home-snapshot.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../src/components/mini/veto-home-snapshot.css",import.meta.url),"utf8");
 assert.match(src,/setPacket\(previous => \{/);
 assert.match(src,/previous\.key===key\?previous\.response:null/);
 assert.match(src,/selectHomeMarketEvidence\(/);
 assert.match(src,/const selected=selectHomeMarketEvidence\(/);
 assert.doesNotMatch(src,/response: valid \? response : fallback/);
 assert.match(src,/if \(!canceled\) setPacket\(previous => \(\{/);
 assert.match(src,/selectHomeMarketEvidence\(null,packet\.response,symbol,interval,now,"RECEIVED"\)/);
 assert.match(src,/aria-busy=\{busy\}/);
 assert.match(src,/busy && result \? <p className="vc-home-snapshot__refreshing"/);
 assert.match(css,/vc-home-snapshot__refreshing/);
 assert.doesNotMatch(src,/localStorage|sessionStorage|placeOrder|Math\.random/);
});


test("Real VETO Eye pauses work in background and recovers Android WebGL loss without replacing the globe",()=>{
 const eye=readFileSync(new URL("../src/components/world/veto-world-eye.tsx",import.meta.url),"utf8");
 const renderer=readFileSync(new URL("../src/components/world/veto-earth-webgl.ts",import.meta.url),"utf8");
 assert.match(eye,/createEyeWebGlobe\(element,imagery,landMask\(\)\)/);
 assert.match(eye,/webglcontextlost/);
 assert.match(eye,/webglcontextrestored/);
 assert.match(eye,/event\.preventDefault\(\)/);
 assert.match(eye,/gpu\.current=null;\s*setWebglLost\(true\)/);
 assert.match(eye,/setWebglEpoch\(value=>value\+1\)/);
 assert.match(eye,/if\(renderer\)setWebglLost\(false\)/);
 const restore=eye.slice(eye.indexOf("const onRestored=()=>"),eye.indexOf('element.addEventListener("webglcontextlost"'));
 assert.doesNotMatch(restore,/setWebglLost\(false\)/);
 assert.match(eye,/\[imagery,webglEpoch\]/);
 assert.match(eye,/visibility:webglLost\?"hidden":"visible"/);
 assert.match(eye,/document\.visibilityState==="hidden"/);
 assert.match(eye,/document\.addEventListener\("visibilitychange",resume\)/);
 assert.match(eye,/document\.removeEventListener\("visibilitychange",resume\)/);
 assert.match(eye,/window\.cancelAnimationFrame\(handle\)/);
 assert.match(eye,/tick-lastCpuPaint\.current<40/);
 assert.match(eye,/if\(!webglActive\)\{/);
 assert.match(eye,/drawSphere\(ctx,cx,cy,radius,view,landMask\(\)\)/);
 assert.match(renderer,/gl\.drawArrays|gl!\.drawArrays/);
 assert.doesNotMatch(eye,/Math\.random\(|submitOrder\(|placeOrder\(/);
});

test("VETO Source AI selection requires exact symbol, source and expiry",()=>{
 const ai=readFileSync(new URL("../src/components/mini/veto-source-ai.tsx",import.meta.url),"utf8");
 assert.match(ai,/selectFreshEnginePublication\(prev\.key===key\?prev\.packet:null,null,symbol,Date\.now\(\),"TRANSPORT_ERROR"\)/);
 assert.match(ai,/selectFreshEnginePublication\(null,packet,symbol,Date\.now\(\),"RECEIVED"\)/);
 assert.match(ai,/selectFreshEnginePublication\(null,engine\.packet,symbol\?\?"",clock,"RECEIVED"\)/);
 assert.match(ai,/const currentPacket=active&&engine\.key===engineKey/);
 assert.match(ai,/document\.addEventListener\("visibilitychange",onForeground\)/);
 assert.doesNotMatch(ai,/executeOrder\(|placeOrder\(|submitOrder\(/);

 const now=2_000_000_000_000;
 const missing={runtime:null,state:null,safety:null,admission:null,consensus:null};
 const offline=projectEngineReadOnly("BTC",missing,now);
 assert.equal(offline.state,"OFFLINE");
 const observed={...offline,state:"OBSERVED"};
 assert.equal(selectFreshEnginePublication(observed,null,"BTC",now,"TRANSPORT_ERROR"),observed);
 assert.equal(selectFreshEnginePublication(observed,offline,"BTC",now,"RECEIVED"),offline);
 assert.equal(selectFreshEnginePublication(observed,null,"BTC",now,"RECEIVED"),null);
 assert.equal(selectFreshEnginePublication(observed,{...offline,symbol:"ETH"},"BTC",now,"RECEIVED"),null);
 assert.equal(selectFreshEnginePublication(observed,{...offline,source:"SPOOF"},"BTC",now,"RECEIVED"),null);
 assert.equal(selectFreshEnginePublication(observed,{...offline,executionEnabled:true},"BTC",now,"RECEIVED"),null);
 assert.equal(selectFreshEnginePublication(observed,{...offline,validUntil:now},"BTC",now,"RECEIVED"),null);
 assert.equal(selectFreshEnginePublication({...observed,checkedAt:now-26_000},null,"BTC",now,"TRANSPORT_ERROR"),null);
 assert.equal(selectFreshEnginePublication(observed,null,"ETH",now,"TRANSPORT_ERROR"),null);
});


test("Original VETO Eye visibility, low-end fallbacks and source flags remain source-honest",()=>{
 const eye=readFileSync(new URL("../src/components/world/veto-world-eye.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../src/components/world/veto-world-eye.css",import.meta.url),"utf8");
 assert.match(eye,/if\(document\.visibilityState==="hidden" \|\| pendingPaint\.current!==null\)return/);
 assert.match(eye,/if\(document\.visibilityState==="visible"\)\{/);
 assert.match(eye,/window\.cancelAnimationFrame\(pendingPaint\.current\)/);
 assert.match(eye,/lastCpuPaint\.current=0/);
 assert.match(eye,/typeof ResizeObserver!=="undefined"\?new ResizeObserver\(measure\):null/);
 assert.match(eye,/observer\?\.observe\(parent\)/);
 assert.match(eye,/observer\?\.disconnect\(\)/);
 assert.match(eye,/setRenderMode\(renderer\?"WEBGL":"2D"\)/);
 assert.match(eye,/setRenderMode\("2D"\)/);
 assert.match(eye,/webglcontextlost/);
 assert.match(eye,/webglcontextrestored/);
 assert.match(eye,/data-mode=\{renderMode\}/);
 assert.match(eye,/renderMode==="WEBGL"\?"3D \/ WEBGL"/);
 assert.match(eye,/renderMode==="2D"\?"2D \/ SAFE"/);
 assert.match(eye,/visibleEvents\.length>0\?"NASA \/ USGS · OBSERVED EVENTS"/);
 assert.match(eye,/visiblePolicyDocs\.length>0\?"POLICY · PUBLISHED SOURCES":"NO EVENTS IN WINDOW"/);
 assert.match(css,/\.veto-world-eye__render-mode/);
 assert.match(css,/@media\(max-width:740px\)/);
 assert.doesNotMatch(eye,/Math\.random\(|fakeEvents|fakeGlobe|submitOrder\(/);
});


test("Market snapshot rejects malformed, wrong-asset and expired responses; preserves verified data only on transport failure",()=>{
 const now=1_900_000_000_000;
 const duration=900_000,boundary=Math.floor(now/duration)*duration;
 const bars=Array.from({length:55},(_,i)=>{
   const at=boundary-(55-i)*duration,close=100+i;
   return {at,closedAt:at+duration-1,open:close-0.25,high:close+1,
     low:close-1,close,volume:25};
 });
 const observedAt=bars.at(-1).closedAt;
 const good={symbol:"BTC",interval:"15m",source:"HYPERLIQUID_PUBLIC_CLOSED",
   observedAt,computedAt:now-1_000,expiresAt:now+35_000,bars,
   analysis:{at:observedAt,latest:bars.at(-1).close}};
 const receive=(packet,asset="BTC",period="15m")=>
   selectHomeMarketEvidence(good,packet,asset,period,now,"RECEIVED");
 const failure=(old,asset="BTC",period="15m")=>
   selectHomeMarketEvidence(old,null,asset,period,now,"TRANSPORT_ERROR");
 assert.equal(validHomeMarketEvidence(good,"BTC","15m",now),true);
 assert.equal(receive(good),good);
 assert.equal(receive(null),null);
 assert.equal(receive({...good,symbol:"ETH"}),null);
 assert.equal(receive({...good,interval:"1h"}),null);
 assert.equal(receive({...good,source:"SPOOF"}),null);
 assert.equal(receive({...good,expiresAt:now}),null);
 assert.equal(receive({...good,computedAt:now+3_000}),null);
 assert.equal(receive({...good,bars:bars.slice(0,54)}),null);
 assert.equal(receive({...good,bars:[...bars.slice(0,-1),{...bars.at(-1),close:0}]}),null);
 assert.equal(receive({...good,analysis:{at:observedAt-900_000,latest:154}}),null);
 assert.equal(receive({...good,analysis:{at:observedAt,latest:999}}),null);
 assert.equal(receive({...good,bars:[...bars.slice(0,-1),{...bars.at(-1),high:1}]}),null);
 assert.equal(receive({...good,bars:[...bars.slice(0,-1),{...bars.at(-1),closedAt:now+900_000}]}),null);
 assert.equal(receive({...good,bars:[...bars.slice(0,-1),{...bars.at(-1),at:bars.at(-2).at}]}),null);
 assert.equal(receive({...good,bars:[...bars.slice(1,2),bars[0],...bars.slice(2)]}),null);
 assert.equal(receive({...good,bars:[...bars.slice(0,53),bars[54]]}),null);
 assert.equal(failure(good),good);
 assert.equal(failure(good,"ETH"),null);
 assert.equal(failure(good,"BTC","1h"),null);
 assert.equal(failure({...good,expiresAt:now}),null);
});


test("VETO Eye official sources recover after aborted mobile requests and never poll while hidden",()=>{
 const source=readFileSync(new URL("../src/components/world/use-world-events.ts",import.meta.url),"utf8");
 const eye=readFileSync(new URL("../src/components/world/veto-world-eye.tsx",import.meta.url),"utf8");
 const ai=readFileSync(new URL("../src/components/mini/veto-source-ai.tsx",import.meta.url),"utf8");
 assert.match(eye,/useWorldEvents\(\)/);
 assert.match(ai,/useWorldEvents\(Boolean\(active&&question&&intent\.kind==="WORLD"/);
 assert.match(source,/let alive=true,inFlight=false/);
 assert.match(source,/if\(!alive\|\|inFlight\|\|document\.visibilityState==="hidden"\)return/);
 assert.match(source,/const c=new AbortController\(\)/);
 assert.match(source,/activeController=c/);
 assert.match(source,/activeController\?\.abort\(\)/);
 assert.match(source,/document\.addEventListener\("visibilitychange",onVisibility\)/);
 assert.match(source,/document\.removeEventListener\("visibilitychange",onVisibility\)/);
 assert.match(source,/if\(!alive\|\|document\.visibilityState==="hidden"\)return/);
 assert.match(source,/if\(activeController===c\)activeController=null/);
 assert.match(source,/inFlight=false/);
 assert.match(source,/window\.clearInterval\(interval\)/);
 assert.match(source,/refresh\(\)/);
 assert.doesNotMatch(source,/const c=new AbortController\(\);\s*let deadline/);
});
