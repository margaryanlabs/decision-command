import { Activity, Shield, ShieldAlert, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import type { EffectiveMarketSafetySnapshot } from "@/data/intelligence/use-market-safety";
import { commandAdmissionEdge, commandRiskMeasures, commandSourceQuote } from "@/domain/command-live-projection";
import { presentCommandDecision } from "@/domain/command-mini-policy";
import "./veto-live-evidence.css";

function words(ru: boolean, ruText: string, enText: string) { return ru ? ruText : enText; }
function dollar(value: number | null) {
  return value !== null && Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: value >= 1000 ? 0 : 3 }).format(value)
    : "—";
}
/**
 * Market pricing, trade admissions and market-safety scores remain different
 * sources. Never label a live quote as an approved trading recommendation.
 */
export function VetoLiveEvidence({ snapshot, now, safety, riskTrusted, ru }: {
  snapshot: VetoLiveSnapshot;
  now: number;
  safety: EffectiveMarketSafetySnapshot | null;
  riskTrusted: boolean;
  ru: boolean;
}) {
  const quote = commandSourceQuote(snapshot, now);
  const action = presentCommandDecision(snapshot.state, snapshot.isLive && snapshot.evidencePhase === "LIVE");
  const isDecisionCurrent = action !== "UNAVAILABLE";
  const edge = commandAdmissionEdge(snapshot.descriptiveAdmission, isDecisionCurrent);
  const risks = commandRiskMeasures(safety, riskTrusted);
  return <section className="vc-evidence-lens" aria-label={words(ru, "Котировки и исходный риск-контроль", "Market quote and original risk control")}>
    <div className="vc-evidence-lens__header">
      <span><Activity size={15}/> VETO / MARKET READOUT</span>
      <span className={quote.state === "LIVE" ? "live" : "offline"}><i/>{quote.state === "LIVE" ? "QUOTE LIVE" : "QUOTE UNAVAILABLE"}</span>
    </div>
    <div className="vc-evidence-lens__quote">
      <div><small>{words(ru,"Цена рынка Hyperliquid","Hyperliquid observed price")}</small>
        <strong>{quote.state === "LIVE" ? dollar(quote.price) : "—"}</strong></div>
      <div className="vc-evidence-lens__change"><small>{words(ru,"Изменение за 24 часа","24h observed change")}</small>
        {quote.state === "LIVE" && quote.change24h !== null
          ? <strong data-sign={quote.change24h>=0?"up":"down"}>{quote.change24h>=0?<TrendingUp size={16}/>:<TrendingDown size={16}/>}
            {quote.change24h>=0?"+":""}{quote.change24h.toFixed(2)}%</strong>
          : <strong>—</strong>}</div>
    </div>
    {quote.state === "LIVE" && !isDecisionCurrent
      ? <p className="vc-evidence-lens__separation"><ShieldAlert size={15}/>
        {words(ru,"Котировка свежая, но торговый Decision Engine не подтвердил вход. Это НЕ сигнал купить или продать.",
          "Price data is fresh, but Decision Engine has NOT approved an entry. This is NOT a buy or sell signal.")}</p>
      : null}
    <div className="vc-evidence-lens__risk-head"><div><span>VETO / RISK GATE</span><b>{words(ru,"Исходная проверка рыночного риска","Original market risk assessment")}</b></div>
      <span>{riskTrusted && snapshot.safetyScore !== null ? Math.round(snapshot.safetyScore)+"/100" : "—"}</span>
    </div>
    {risks.length ? <div className="vc-evidence-lens__risks">
      {risks.map(item=><div className="vc-evidence-lens__factor" key={item.key}>
        <div><span>{ru?item.labelRu:item.labelEn}</span><b>{Math.round(item.value)}/100</b></div>
        <div className="vc-evidence-lens__track"><i style={{width:Math.max(0,Math.min(100,item.value))+"%"}}
          data-level={item.value>=70?"high":item.value>=40?"medium":"low"}/></div>
      </div>)}
    </div> : <p className="vc-evidence-lens__missing"><Shield size={15}/>
      {words(ru,"Рыночные факторы не подтверждены свежим источником. Пустые данные не означают низкий риск.",
        "Risk factors are not backed by fresh evidence. Missing data does not mean low risk.")}</p>}
    {edge ? <div className="vc-evidence-lens__edge"><ShieldCheck size={16}/><div>
      <b>{words(ru,"Экономический барьер сделки","Trade economic hurdle")}</b>
      <span>{words(ru,"Оценка после расходов","Net edge estimate")} {edge.netBps.toFixed(1)} bps · {words(ru,"Порог","Required")} {edge.requiredBps.toFixed(1)} bps</span>
      <small>{words(ru,"Оценка движка — не вероятность прибыли и не гарантированный результат.","Engine estimate, not a win probability or promised return.")}</small></div></div> : null}
    <p className="vc-evidence-lens__foot">{words(ru,
      "Шкалы риска — оценки исходного движка, а не вероятности потерь. Персональный риск портфеля здесь не рассчитывается.",
      "Risk scales are original engine readings, not loss probabilities. Personal portfolio risk is not evaluated here.")}</p>
  </section>;
}
