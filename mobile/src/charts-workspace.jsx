import {PointReferenceCard} from "./point-reference-card.jsx";
import React,{lazy,Suspense,useEffect,useState} from "react";
const EmbeddedTerminal=lazy(()=>import("./embedded-terminal.jsx"));
import {MARKET_ASSETS,currentSnapshot} from "./market-context.mjs";
import {VerifiedCandleChart} from "./verified-candle-chart.tsx";
import {FinancialReceipt} from "./financial-receipt.jsx";
import {readRegime,readScenario} from "./shared/veto-ai-research-visuals.ts";
export function ChartsWorkspace({market,onAsset,onAsk,ru,terminalMarket,active,light,onContext,onNavigate,chartSelection,onCopilot,selectedPoint,onPointAsk,onWatchEvents,onObserverEvents,ownerEpoch}){
 const t=(en,rus)=>ru?rus:en;
 const snapshot=currentSnapshot(market),symbol=market.symbol;
 const [visited,setVisited]=useState(false);
 useEffect(()=>{if(active)setVisited(true)},[active]);
 const regime=snapshot?readRegime(snapshot.reply.evidence.find(e=>e.tool==="market")?.payload,symbol):null;
 const scenario=snapshot?readScenario(snapshot.reply.evidence.find(e=>e.tool==="challenge")?.payload,snapshot.reply.evidence.find(e=>e.tool==="market")?.payload,symbol):null;
 return <section className="workspace charts-workspace" aria-label={t("Charts","Графики")}>
 {selectedPoint&&<PointReferenceCard point={selectedPoint} ru={ru} onAsk={onPointAsk} chart/>}
 {(active||visited)&&<Suspense fallback={<div role="status" className="chart-runtime-loading">{t("Loading VETO Charts…","Загрузка VETO Charts…")}</div>}><EmbeddedTerminal ownerEpoch={ownerEpoch} active={active} ru={ru} market={terminalMarket?.coin??null} light={light} onContext={onContext} onAsk={onCopilot} onWatchEvents={onWatchEvents} onObserverEvents={onObserverEvents} onNavigate={onNavigate}/></Suspense>}{snapshot&&<details className="evidence-fold"><summary>{t("AI evidence snapshots","Снимки доказательств AI")}</summary><div className="chart-top"><label>{t("Instrument","Инструмент")}<select value={symbol} onChange={e=>onAsset(e.target.value)}>{MARKET_ASSETS.map(a=><option key={a}>{a}</option>)}</select></label><span>Binance.US · Spot · 1h</span></div>
 {snapshot?<><VerifiedCandleChart key={symbol+snapshot.observedMs} reply={snapshot.reply} asset={symbol} ru={ru} archived={snapshot.archived}/>{!snapshot.archived&&<FinancialReceipt reference={snapshot.financialReference} asset={symbol} reply={snapshot.reply} ru={ru}/>}{regime&&<div className="chart-evidence"><strong>{t("Market structure","Структура рынка")}</strong><p>{regime.trend} · {regime.structure} · {regime.volatilityState}</p></div>}{scenario&&<div className="chart-evidence"><strong>{t("Unproven scenario","Непроверенный сценарий")}</strong><p>{scenario.direction} · WAIT</p><small>{t("Expires","Истекает")}: {new Date(scenario.expiresMs).toISOString()}</small></div>}</>:<div className="chart-empty"><h2>{t("No verified candles yet","Пока нет подтверждённых свечей")}</h2><p>{t("Ask VETO AI for a market brief. Only validated closed-candle evidence from that instrument can appear here.","Запросите обзор рынка в VETO AI. Здесь отображаются только проверенные закрытые свечи выбранного инструмента.")}</p></div>}
 <button className="primary" onClick={()=>onAsk(symbol)}>{t("Ask VETO about this instrument","Спросить VETO об инструменте")}</button><p className="privacy-note">{t("Drawings and chart layout are retained for this session only. Existing browser archives are not imported. Research only; no execution.","Рисунки и компоновка сохраняются только в текущей сессии. Старые архивы браузера не импортируются. Только исследование, без исполнения.")}</p></details>}</section>
}
