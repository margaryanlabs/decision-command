import type {ValidationReport} from "@/domain/veto-charts-v113-validation";
import type {VetoProofDeskResult,RelativeEvidenceStatus} from "@/domain/veto-proof-desk";
import {projectStrategyReview} from "@/domain/veto-copilot-strategy-review.mjs";
const labels:Record<RelativeEvidenceStatus,[string,string]>={
 INSUFFICIENT_SAMPLE:["Insufficient closed trades","Недостаточно закрытых сделок"],
 NO_CONTROL_ADVANTAGE:["No mean advantage over control","Среднего преимущества над контролем нет"],
 MIXED_FOLDS:["Mixed historical windows","Неоднородные исторические окна"],
 DESCRIPTIVE_ONLY:["Historical description only","Только историческое описание"]
};
export function VetoCopilotStrategyReview({report,proof,ru}:{report:ValidationReport;proof:VetoProofDeskResult|null;ru:boolean}){
 const r=projectStrategyReview(report,proof);
 const tr=(en:string,ruText:string)=>ru?ruText:en;
 const n=(v:number)=>new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumFractionDigits:3}).format(v);
 return <section className="vcp-action-preview" data-veto-strategy-review data-strategy-review-state={r.status}>
  <strong>VETO Strategy Intelligence</strong>
  <small>{tr("Independent historical experiment, not the chart's current context. No strategy selection or ranking.","Отдельный исторический эксперимент, не текущий контекст графика. Без выбора победителя или рейтинга.")}</small>
  {r.status==="WITHHELD"?<p role="status">{tr("Comparable proof unavailable; no assessment substituted.","Сопоставимые доказательства недоступны; подставной оценки нет.")} · {r.reason}</p>:<>
   <small>Hyperliquid · {r.symbol} · {r.interval} · {r.bars} {tr("closed bars","закрытых свечей")}</small>
   <small>{new Date(r.firstAt).toISOString()} — {new Date(r.lastAt).toISOString()}</small>
   <small>{tr("Model costs","Модельные издержки")}: {tr("fee","комиссия")} {n(r.costs.feeBps)} bps · {tr("slippage","проскальзывание")} {n(r.costs.slippageBps)} bps</small>
   <small>{r.fundingMethod==="OBSERVED_RATE_ESTIMATE"?tr("Observed funding rates, estimated payments","Наблюдаемые ставки funding, оценочные платежи"):tr("Assumed funding rate","Условная ставка funding")+" · "+n(r.costs.fundingBpsPer8h)+" bps / 8h"}</small>
   {r.entries.map(e=><div key={e.strategy} data-strategy-proof={e.status}>
    <strong>{e.strategy}</strong>
    <small>{labels[e.status][ru?1:0]} · {e.closedTrades} {tr("closed trades","закрытых сделок")}</small>
    <small>{tr("Mean / worst difference vs BUY_HOLD","Средняя / худшая разница с BUY_HOLD")}: {n(e.meanDeltaVsControlPp)} / {n(e.worstDeltaVsControlPp)} {tr("pp","п.п.")}</small>
    <small>{tr("Better than control","Лучше контроля")}: {e.betterThanControlFolds}/{e.matchedFolds} {tr("windows","окон")}</small>
   </div>)}
  </>}
  <small>{tr("No independent prospective validation, actual fills, verified market impact or proven alpha. Mean window return is not compounded performance.","Нет независимой проспективной проверки, фактических исполнений, подтверждённого рыночного воздействия или доказанной альфы. Среднее окон не является сложной доходностью.")}</small>
  <small>WAIT · {tr("No execution authority","Нет полномочий на исполнение")}</small>
 </section>;
}
