/**
 * VETO Charts V70 — portable source-bound Lens Evidence Passport.
 *
 * This function re-validates the selected line/zone/event against the exact
 * CLOSED-CANDLE slice displayed right now. It never invents a certainty
 * percentage, target, execution or outcome and does not call an AI service.
 */
import type { ChartContext, ChartIntelligenceObject } from "./chart-intelligence.ts";
import { chartSliceKey } from "./chart-intelligence.ts";
export type VetoLensPassport = {
  state: "CONFIRMED" | "CANDIDATE" | "WITHHELD";
  reason:
    "VERIFIED_CLOSED_CANDLES" | "STRUCTURE_CHANGE_CANDIDATE" |
    "SOURCE_NOT_READY" | "MISMATCHED_SLICE" | "BAD_PROVENANCE" |
    "FUTURE_EVIDENCE" | "BROKEN_OBJECT";
  asOf: number | null;
  latestCloseTime: number | null;
  confirmedAt: number | null;
  anchorCount: number;
  source: "Hyperliquid/candleSnapshot" | null;
  snapshotKey: string | null;
  replayReconstruction: boolean;
  finding: {ru:string;en:string};
  limitation: {ru:string;en:string};
};
const message = (ru:string,en:string) => ({ru,en});
const withheld = (
  context: ChartContext,
  reason: Exclude<VetoLensPassport["reason"],
    "VERIFIED_CLOSED_CANDLES" | "STRUCTURE_CHANGE_CANDIDATE">,
): VetoLensPassport => ({
  state:"WITHHELD",reason,
  asOf:null, latestCloseTime:null, confirmedAt:null, anchorCount:0,
  source:null,snapshotKey:null,replayReconstruction:context.replaying,
  finding:message("Доказательство на текущем срезе не подтверждено.",
    "Evidence is not verified for the current market slice."),
  limitation:message("Нет оснований делать вывод или торговое действие.",
    "No verified basis for a market conclusion or trade."),
});
const kindFinding = (obj:ChartIntelligenceObject):VetoLensPassport["finding"] => {
  if(obj.kind==="support_zone" || obj.kind==="resistance_zone")
    return message(
      "Уровень сформирован кластером подтверждённых экстремумов закрытых свечей.",
      "Level formed by a cluster of confirmed extrema on closed candles.");
  if(obj.kind==="trendline")
    return message("Линия проходит через подтверждённые опоры; продолжение лишь геометрическое.",
      "Line connects confirmed anchors; its extension is geometric only.");
  if(obj.kind==="fibonacci")
    return message("Уровни коррекции вычислены между подтверждёнными опорами, не как цели.",
      "Retracement is measured between confirmed anchors, not price targets.");
  if(obj.kind==="structure_event")
    return obj.state==="CANDIDATE"
      ? message("SHIFT? отмечает возможное изменение структуры, но не подтверждает разворот.",
          "SHIFT? marks a possible structure shift, not a confirmed reversal.")
      : message("BOS — зафиксированное закрытие за ранее подтверждённым swing.",
          "BOS is an observed close beyond a previously confirmed swing.");
  return message("Экстремум подтверждён последующими закрытыми свечами.",
    "Pivot was confirmed by later closed candles.");
};
const limitations = (obj:ChartIntelligenceObject):VetoLensPassport["limitation"] => {
  if(obj.kind==="structure_event" && obj.state==="CANDIDATE")
    return message("SHIFT? не равен подтверждённому развороту, не является входом или прогнозом.",
      "SHIFT? is neither a confirmed reversal nor entry or forecast.");
  if(obj.kind==="support_zone"||obj.kind==="resistance_zone")
    return message("Кластер может пересчитаться. Исчезновение уровня не доказывает пробой.",
      "Cluster may be recalculated. Disappearance does not establish a break.");
  if(obj.kind==="fibonacci")
    return message("Fibonacci не определяет будущую цель или вероятность достижения.",
      "Fibonacci is not a predicted price target or probability.");
  return message("Исторический факт не подтверждает будущую цену или прибыльность сделки.",
    "Historical evidence does not predict price or trade profitability.");
};
export function buildVetoLensPassport(
  context:ChartContext,obj:ChartIntelligenceObject|null,
):VetoLensPassport {
  const res=context.result;
  if(res.status!=="READY" || !Number.isSafeInteger(res.lastCloseTime) ||
      !res.rows.length) return withheld(context,"SOURCE_NOT_READY");
  if(!obj || context.selectedObjectId!==obj.id ||
      obj.symbol!==context.symbol || obj.interval!==context.interval ||
      obj.asOf!==context.asOf || context.asOf!==res.lastCloseTime!+1)
    return withheld(context,"MISMATCHED_SLICE");
  if(obj.state==="BROKEN")return withheld(context,"BROKEN_OBJECT");
  if(obj.source!=="Hyperliquid/candleSnapshot" ||
      obj.algorithmVersion!=="veto-chart-objects/10.1" ||
      !Number.isFinite(obj.price) || obj.price<=0 ||
      obj.anchors.length<1 || obj.anchors.length>500 ||
      obj.candleRefs.length<1 || obj.candleRefs.length>2000 ||
      !Number.isSafeInteger(obj.confirmedAt) ||
      !Number.isSafeInteger(obj.endTime))
    return withheld(context,"BAD_PROVENANCE");
  const closeTimes=new Set<number>(res.rows.map(row=>row.closeTime));
  if(obj.confirmedAt>context.asOf || obj.endTime>res.lastCloseTime! ||
      obj.anchors.some(a=>a.time>res.lastCloseTime! || a.confirmedAt>context.asOf) ||
      obj.candleRefs.some(t=>t>res.lastCloseTime!))
    return withheld(context,"FUTURE_EVIDENCE");
  if(!closeTimes.has(obj.confirmedAt) ||
      obj.candleRefs.some(t=>!closeTimes.has(t)) ||
      obj.anchors.some(a=>{
        const row=res.rows[a.index];
        if(!row || row.closeTime!==a.time || !closeTimes.has(a.confirmedAt) ||
            !Number.isFinite(a.price) || a.price<=0) return true;
        return a.price!==row.high && a.price!==row.low && a.price!==row.close;
      }))
    return withheld(context,"BAD_PROVENANCE");
  const candidate=obj.kind==="structure_event" && obj.state==="CANDIDATE";
  return {
    state:candidate?"CANDIDATE":"CONFIRMED",
    reason:candidate?"STRUCTURE_CHANGE_CANDIDATE":"VERIFIED_CLOSED_CANDLES",
    asOf:context.asOf,latestCloseTime:res.lastCloseTime,
    confirmedAt:obj.confirmedAt,anchorCount:obj.anchors.length,
    source:"Hyperliquid/candleSnapshot",snapshotKey:chartSliceKey(context),
    replayReconstruction:context.replaying,
    finding:kindFinding(obj),limitation:limitations(obj),
  };
}
