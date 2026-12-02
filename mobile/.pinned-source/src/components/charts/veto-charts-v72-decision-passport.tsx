import { useEffect, useMemo, useState } from "react";
import type { Candle } from "@/data/market/market-intelligence";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import type { VetoNowSnapshot } from "@/domain/veto-charts-now";
import type { VetoLivePulse } from "@/domain/veto-live-pulse";
import type { VetoLiquidityResult } from "@/domain/veto-charts-v71-liquidity";
import {
  buildVetoResearchPassport, captureVetoResearchObservation,
  resolveVetoResearchOutcome, VETO_OBSERVATION_LIMIT,
  VETO_OBSERVATION_HORIZON_BARS, type VetoResearchObservation,
  type VetoPassportReason,
} from "@/domain/veto-charts-v72-decision-passport";
import {buildVetoDecisionTwin} from "@/domain/veto-decision-twin";
import "./veto-charts-v72-decision-passport.css";

const reasonText:Record<VetoPassportReason,{ru:string;en:string}>={
  NOT_LIVE:{ru:"Живой поток не подтверждён или включён Replay.",en:"Live feed unavailable or Replay active."},
  WRONG_INSTRUMENT:{ru:"Этот источник не подтверждает выбранный perpetual-контракт.",en:"This venue does not verify the selected perpetual contract."},
  CLOSED_CANDLES_UNVERIFIED:{ru:"Закрытые свечи не подтверждены.",en:"Closed-candle evidence is not verified."},
  CLOSED_CANDLES_STALE:{ru:"Последняя подтверждённая свеча устарела.",en:"The last confirmed candle is stale."},
  FLOW_UNVERIFIED:{ru:"Идёт сверка исполнений со стаканом. Пока оцениваем только подтверждённые свечи.",en:"Matching executions with book depth. Closed candles remain the confirmed context."},
  LIQUIDITY_UNVERIFIED:{ru:"VETO собирает три последовательных снимка стакана для оценки ликвидности.",en:"VETO is collecting three consecutive order-book snapshots to assess liquidity."},
  FLOW_BOOK_DIVERGENCE:{ru:"Исполнения и заявки противоречат друг другу.",en:"Executions and resting liquidity diverge."},
  OBSERVED_CONTEXT_ONLY:{ru:"Источники позволяют изучить контекст, но не подтверждают торговое преимущество.",en:"Evidence is observable, but no trading edge is established."},
};
const percent=(v:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2,signDisplay:"always"}).format(v)+"%";
const price=(n:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:n<1?6:2}).format(n);
const utc=(t:number)=>new Date(t).toISOString().replace("T"," ").slice(0,16)+" UTC";

/**
 * Source-bound session-only research overlay. Not a position journal, not
 * trade execution, not a forecast, not an institutional decision receipt.
 * Local state intentionally disappears on refresh / instrument changes.
 */
export function VetoDecisionResearchPanel({symbol,quote,market,chart,pulse,liquidity,
  candles,interval,enabled,feedLive,ru}:{
  symbol:string;quote:string;market:VetoMarket|null;chart:VetoNowSnapshot|null;
  pulse:VetoLivePulse;liquidity:VetoLiquidityResult;
  candles:readonly Candle[];interval:AutoChartInterval;
  enabled:boolean;feedLive:boolean;ru:boolean;
}){
  const [observations,setObservations]=useState<VetoResearchObservation[]>([]);
  useEffect(()=>{setObservations([]);},[symbol,quote,interval,enabled]);
  const now=Date.now();
  const passport=buildVetoResearchPassport({
    symbol,quote,market,chart,pulse,liquidity,interval,enabled,feedLive,now,
  });
  const eligible=useMemo(
    ()=>observations.filter(o=>o.symbol===symbol&&o.interval===interval),
    [observations,symbol,interval],
  );
  const candidate=captureVetoResearchObservation({passport,candles,now});
  const canCapture=!!candidate&&!eligible.some(o=>o.id===candidate.id);
  const record=()=>{
    const at=Date.now();
    const fresh=buildVetoResearchPassport({
      symbol,quote,market,chart,pulse,liquidity,interval,enabled,feedLive,now:at,
    });
    const next=captureVetoResearchObservation({passport:fresh,candles,now:at});
    if(!next)return;
    setObservations(existing=>existing.some(o=>o.id===next.id)
      ? existing : [next,...existing].slice(0,VETO_OBSERVATION_LIMIT));
  };
  return <section className="v72-passport" data-v72-decision-passport
    data-v72-passport-state={passport.state}
    data-v72-passport-reason={passport.reason}>
    <div className="v72-passport-head">
      <div><span className="v72-passport-mark" aria-hidden="true">◆</span>
        <strong>VETO / MARKET EVIDENCE</strong></div>
      <span>{passport.state==="OBSERVED"?(ru?"СВЕРЕНО":"VERIFIED"):(ru?"ПРОВЕРКА":"CHECKING")}</span>
    </div>
    <p className="v72-passport-explainer">{ru?reasonText[passport.reason].ru:reasonText[passport.reason].en}</p>
    <div className="v72-passport-metrics">
      <div><small>{ru?"Проверенная свеча":"Closed candle"}</small>
        <strong>{passport.candleCloseTime!==null
          ? utc(passport.candleCloseTime):"—"}</strong></div>
      <div><small>{ru?"Направление свечного контекста":"Candle context"}</small>
        <strong>{passport.direction??"—"}</strong></div>
      <div><small>{ru?"Поток / L2":"Flow / L2"}</small>
        <strong>{passport.flow??"—"} / {passport.liquidityBidShare!==null
          ? Math.round(passport.liquidityBidShare*100)+"% bid":"—"}</strong></div>
      <div><small>{ru?"Рыночные свидетельства":"Market evidence"}</small>
        <strong>{passport.state==="OBSERVED"
          ? (ru?"ПОТОК И СТАКАН СВЕРЕНЫ":"FLOW / BOOK MATCHED")
          : (ru?"СВЕРЯЕМ ПОТОК":"VALIDATING FLOW")}</strong></div>
    </div>
    <div className="v72-passport-boundary">
      <span>{ru?"Ближайшая условная граница":"Nearest conditional boundary"}</span>
      <strong>{passport.boundary
        ? (passport.boundary.direction==="ABOVE"?(ru?"Выше ":"Above "):(ru?"Ниже ":"Below "))
          +price(passport.boundary.price) : "—"}</strong>
      <small>{ru
        ?"Граница для наблюдения, не рассчитанный вход. Риск и размер позиции доступны после отдельной проверки сценария."
        :"A level to watch, not an entry. Risk and position sizing require a separate scenario check."}</small>
    </div>
    <details className="v72-ledger" data-v189-observation-ledger>
      <summary className="v72-ledger-head">
        <strong>{ru?"Журнал наблюдений":"Observation journal"}</strong>
        <span>{eligible.length}/{VETO_OBSERVATION_LIMIT}</span>
      </summary>
      <p>{ru
        ?"Журнал этой вкладки: запись делается вручную только на живом рынке. Через 4 закрытые свечи фиксируется изменение цены — не результат сделки."
        :"Tab-local journal: manually capture a live observation. After 4 closed bars it shows price change, not simulated trading P&L."}</p>
      <button type="button" className="v72-record" disabled={!canCapture}
        onClick={record}>{ru?"Зафиксировать наблюдение":"Record observation"}</button>
      {!eligible.length && <small className="v72-ledger-empty">{ru
        ?"Записей пока нет. Исторические сигналы задним числом не создаются."
        :"No observations yet. Historical signals are never invented retrospectively."}</small>}
      {!!eligible.length && <div className="v72-ledger-records">
        {eligible.map(observation=>{
          const outcome=resolveVetoResearchOutcome(observation,candles,now,symbol,interval);
          const twin=buildVetoDecisionTwin(observation,outcome);
          return <div className="v72-ledger-record" key={observation.id}
            data-v72-outcome-state={outcome.state}>
            <div><strong>{utc(observation.observedAt)}</strong>
              <span>{price(observation.anchorClosePrice)} {quote}</span></div>
            <div><span>{outcome.state==="MEASURED"&&outcome.movePct!==null
              ? (ru?"Δ цены: ":"Price move: ")+percent(outcome.movePct)
              : outcome.state==="PENDING"?(ru?"Ожидаем 4 закрытых свечи":"Waiting for 4 closed bars")
              : (ru?"История изменена или неполна":"History changed or incomplete")}</span>
              <small>{outcome.state==="MEASURED"?utc(outcome.settledAt):outcome.state}</small></div>
            {twin.state==="OBSERVED"&&<div className="v72-twin" data-v118-decision-twin>
              <strong>VETO / COUNTERFACTUAL TWIN</strong>
              <small>{ru?"Зафиксированное направление свечного контекста":"Frozen candle-context direction"}: {observation.marketDirection}</small>
              <span>{ru?"Движение цены по направлению контекста":"Directional price move relative to context"}: {percent(twin.frozenContextMovePct!)}</span>
              <span>{ru?"Противоположный контекст":"Opposite-context move"}: {percent(twin.oppositeContextMovePct!)}</span>
              <small>{ru?"Без позиции — условный эталон 0%. Это НЕ доходность сделки, без комиссий и исполнения.":
                "No exposure reference: 0%. Not trading returns; no costs or fills modeled."}</small>
            </div>}
            {twin.state==="NOT_DIRECTIONAL"&&<small className="v72-twin-note">
              {ru?"Нейтральный контекст: направление не назначается задним числом.":
                "Range/unknown context: no hindsight directional label."}
            </small>}
          </div>;
        })}
      </div>}
    </details>
    <details className="v72-passport-technical">
      <summary>{ru?"Методика и границы анализа":"Evidence methodology and limitations"}</summary>
      <p>{ru
        ?"Здесь отображается контекст биржевых свечей и ликвидности. Подключение к независимому исполнительному движку не подтверждено: этот экран не выдаёт поручений на сделки."
        :"This panel interprets observed candles and liquidity. No independently verified execution engine is attached; this screen cannot place orders."}</p>
    </details>
    <p className="v72-passport-footnote">{ru
      ?"Только публичные рыночные наблюдения Hyperliquid. Никаких BUY/SELL, рассчитанной доходности, пользовательских ордеров или доказанной эффективности. Журнал очищается после обновления страницы."
      :"Hyperliquid public observations only. No BUY/SELL, projected returns, user orders or validated strategy edge. The journal clears on refresh."}
      {" · "}{VETO_OBSERVATION_HORIZON_BARS} {ru?"будущих свечи":"future closed bars"}</p>
  </section>;
}
