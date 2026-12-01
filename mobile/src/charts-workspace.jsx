import React from "react";
import {MARKET_ASSETS,currentSnapshot} from "./market-context.mjs";
import {VerifiedCandleChart} from "./verified-candle-chart.tsx";
import {readRegime,readScenario} from "./shared/veto-ai-research-visuals.ts";
export function ChartsWorkspace({market,onAsset,onAsk,ru}){
 const t=(en,rus)=>ru?rus:en;
 const snapshot=currentSnapshot(market),symbol=market.symbol;
 const regime=snapshot?readRegime(snapshot.reply.evidence.find(e=>e.tool==="market")?.payload,symbol):null;
 const scenario=snapshot?readScenario(snapshot.reply.evidence.find(e=>e.tool==="challenge")?.payload,snapshot.reply.evidence.find(e=>e.tool==="market")?.payload,symbol):null;
 return <section className="workspace charts-workspace" aria-label={t("Charts","Графики")}><div className="workspace-bar"><span className="eyebrow">VETO CHARTS</span><span className="eyebrow">{t("Evidence snapshot","Снимок доказательств")}</span></div>
 <div className="chart-top"><label>{t("Instrument","Инструмент")}<select value={symbol} onChange={e=>onAsset(e.target.value)}>{MARKET_ASSETS.map(a=><option key={a}>{a}</option>)}</select></label><span>Binance.US · Spot · 1h</span></div>
 {snapshot?<><VerifiedCandleChart key={symbol+snapshot.observedMs} reply={snapshot.reply} asset={symbol} ru={ru} archived={snapshot.archived}/>{regime&&<div className="chart-evidence"><strong>{t("Market structure","Структура рынка")}</strong><p>{regime.trend} · {regime.structure} · {regime.volatilityState}</p></div>}{scenario&&<div className="chart-evidence"><strong>{t("Unproven scenario","Непроверенный сценарий")}</strong><p>{scenario.direction} · WAIT</p><small>{t("Expires","Истекает")}: {new Date(scenario.expiresMs).toISOString()}</small></div>}</>:<div className="chart-empty"><h2>{t("No verified candles yet","Пока нет подтверждённых свечей")}</h2><p>{t("Ask VETO AI for a market brief. Only validated closed-candle evidence from that instrument can appear here.","Запросите обзор рынка в VETO AI. Здесь отображаются только проверенные закрытые свечи выбранного инструмента.")}</p></div>}
 <button className="primary" onClick={onAsk}>{t("Ask VETO about this instrument","Спросить VETO об инструменте")}</button><a className="terminal-link" href="https://vetointelligence.com/veto-charts" target="_blank" rel="noopener noreferrer">{t("Open full web terminal (separate context)","Открыть полный веб-терминал (отдельный контекст)")}</a><p className="privacy-note">{t("Not a live price feed. Full AutoCharts, catalog, drawing and touch navigation are not integrated here.","Не поток текущих котировок. Полный AutoCharts, каталог, рисование и жестовая навигация пока не интегрированы.")}</p></section>
}
