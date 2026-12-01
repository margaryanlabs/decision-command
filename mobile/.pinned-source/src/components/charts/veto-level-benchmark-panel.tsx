import { useMemo } from "react";
import type { Candle } from "@/data/market/market-intelligence";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import {
  benchmarkClosedCandleLevels, LEVEL_BENCHMARK_HORIZON, LEVEL_BENCHMARK_MIN_HOLDOUT_TOUCHES,
  type BenchmarkMethod, type LevelBenchmarkStats,
} from "@/domain/veto-charts-v69-level-benchmark";
import "./veto-level-benchmark-panel.css";

const labels: Record<BenchmarkMethod,{ru:string;en:string}> = {
  VETO:{ru:"VETO · подтверждённые уровни",en:"VETO · confirmed levels"},
  ROLLING20:{ru:"Минимум/максимум 20 свечей",en:"Rolling 20-bar extrema"},
  PLACEBO:{ru:"Случайный контроль",en:"Seeded placebo"},
};
const sampleReadout=(stats:LevelBenchmarkStats,ru:boolean)=>{
  const resolved=stats.reacted+stats.broken;
  // Until the sample threshold is reached, show sample coverage instead of a misleading percentage.
  return resolved<LEVEL_BENCHMARK_MIN_HOLDOUT_TOUCHES
    ? resolved+"/"+LEVEL_BENCHMARK_MIN_HOLDOUT_TOUCHES+" "+(ru?"исходов":"outcomes")
    : stats.resolvedReactionShare===null?"—":(stats.resolvedReactionShare*100).toFixed(1)+"%";
};
function EvidenceRow({method,stats,ru}:{
  method:BenchmarkMethod;stats:LevelBenchmarkStats;ru:boolean;
}){
  const denominator=stats.reacted+stats.broken;
  return <div className="v69-row" data-v69-method={method}>
    <div className="v69-row-head">
      <strong>{ru?labels[method].ru:labels[method].en}</strong>
      <span data-v189-sample-state={denominator<LEVEL_BENCHMARK_MIN_HOLDOUT_TOUCHES?"COLLECTING":"REPORTABLE"}>{sampleReadout(stats,ru)}</span>
    </div>
    <small>
      {ru?"Реакций / разрешённых касаний":"Reactions / resolved touches"}
      {" · "}{stats.reacted}/{denominator}
      {" · "}{ru?"все пробы":"all trials"} {stats.trials}
      {" · "}{ru?"не разрешены":"unresolved"} {stats.unresolved}
    </small>
  </div>;
}

/** Non-trading, local research; lazy loaded only when the user opens Research.
 * This uses ONLY closed candles already verified by the chart. No API,
 * database, Supabase, storage, external AI or unbounded background process. */
export function VetoLevelBenchmarkPanel({candles,interval,enabled,ru}:{
  candles: readonly Candle[]; interval: AutoChartInterval;
  enabled:boolean;ru:boolean;
}){
  const report=useMemo(
    ()=>enabled?benchmarkClosedCandleLevels(candles,interval):null,
    [candles,interval,enabled],
  );
  return <section className="v69-research" data-v69-research
    data-v69-status={report?.status??"WITHHELD"}>
    <header>
      <strong>VETO / EVIDENCE LAB</strong>
      <span>{ru?"ИСТОРИЧЕСКАЯ РЕКОНСТРУКЦИЯ":"HISTORICAL RECONSTRUCTION"}</span>
    </header>
    <p>{ru
      ?"Проверяем уровни VETO на следующих закрытых свечах и сравниваем с двумя базовыми методами. Исходные уровни каждый раз пересчитываются только по прошлым данным."
      :"Evaluate VETO levels against two matched baselines using future closed candles. Each historical origin is recalculated from past data only."}</p>
    {!report || report.status==="WITHHELD" ? <p className="v69-withheld">{ru
      ?"Нет проверенного непрерывного ряда закрытых свечей или открыт Replay. Статистика скрыта."
      :"Verified continuous closed-candle evidence unavailable or Replay active. Statistics withheld."}</p>:
      <>
        <div className="v69-source">
          <span>{report.bars} {ru?"свечей":"candles"} · {interval}</span>
          <span>{report.pairedOriginSides} {ru?"парных испытаний":"paired trials"}</span>
          <span>{LEVEL_BENCHMARK_HORIZON} {ru?"следующих свечей":"future bars"}</span>
        </div>
        <strong className="v69-subtitle">{ru?"Отложенная проверка (30%)":"Chronological holdout (30%)"}</strong>
        <div className="v69-results">
          {(["VETO","ROLLING20","PLACEBO"] as const).map(method=>
            <EvidenceRow method={method} stats={report.holdout[method]} ru={ru} key={method}/>)}
        </div>
        {report.status!=="REPORTABLE" && <p className="v69-withheld" data-v69-insufficient>
          {ru
            ?"Исследование продолжается: для оценки нужно минимум 30 разрешённых исходов. Здесь показана выборка, а не процент эффективности."
            :"Research continues: at least 30 resolved outcomes are needed. Sample coverage is shown, not a performance percentage."}
        </p>}
        <details className="v69-details">
          <summary>{ru?"Что именно измеряется?":"What is actually measured?"}</summary>
          <p>{ru
            ?"Успех: после касания уровня закрытие в сторону отскока на 0,5 ATR. Провал: закрытие за уровнем на 0,5 ATR. Если не было касания или исход не разрешён, это учитывается отдельно."
            :"Reaction: after touching the level, a close in the bounce direction by 0.5 ATR. Break: close beyond level by 0.5 ATR. Unreached and unresolved trials remain separate."}</p>
          <p>{ru
            ?"Показанный процент = реакции / (реакции + пробои). Это НЕ вероятность прибыльной сделки и НЕ доля успеха всех уровней. Перекрывающиеся испытания не независимы."
            :"Displayed percentage = reactions / (reactions + breaks). Not win rate, profitability, or success across all trials. Overlapping observations are not independent."}</p>
          <p>{ru
            ?"Исторические прогнозы не были опубликованы заранее: это ретроспективная реконструкция без подглядывания в будущие свечи."
            :"These were not previously published forecasts. This is a non-look-ahead historical reconstruction."}</p>
        </details>
      </>}
  </section>;
}
