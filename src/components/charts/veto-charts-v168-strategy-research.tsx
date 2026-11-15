/** A read-only, optional research lens. Never mount as trade admission or feed it synthetic candles. */
import type { V168ProtocolResult, V168Reason } from "@/domain/veto-charts-v168-strategy-research";
import { formatVetoPrice } from "@/domain/veto-price-format";
import {Activity,ArrowUpRight,Check,ChevronDown,ShieldCheck,Target,TrendingUp} from "lucide-react";
import {useState} from "react";
import type {V170ResearchReceipt} from "@/domain/veto-charts-v170-research-evidence";
import "./veto-charts-v168-strategy-research.css";

const labels: Record<V168Reason, {ru:string; en:string}> = {
  INVALID_SOURCE_RECEIPT: {ru:"Источник не подтверждён",en:"Source receipt not verified"},
  UNSUPPORTED_INSTRUMENT: {ru:"Рынок не поддерживается",en:"Market not supported"},
  INVALID_CLOCK: {ru:"Некорректное время",en:"Invalid clock"},
  INCOMPLETE_HISTORY: {ru:"Недостаточно истории",en:"Not enough history"},
  INVALID_OR_GAPPED_CANDLES: {ru:"Пропуск или ошибка свечей",en:"Invalid or gapped candles"},
  UNCLOSED_OR_STALE_BARS: {ru:"Свечи не закрыты или устарели",en:"Bars not closed or stale"},
  REGIME_NOT_UPTREND: {ru:"Режим не подходит",en:"Regime not eligible"},
  VOLATILITY_OUTSIDE_RESEARCH_RANGE: {ru:"Волатильность вне диапазона исследования",en:"Volatility outside research range"},
  NO_ADAPTIVE_TREND_CONFIRMATION: {ru:"Нет подтверждения трендового входа",en:"Trend recovery not confirmed"},
  NO_CONFIRMED_BREAKOUT: {ru:"Пробой не подтверждён",en:"Breakout not confirmed"},
  CANDIDATE_FOR_RESEARCH_ONLY: {ru:"Кандидат для исследования",en:"Research candidate only"},
  UNKNOWN_PROTOCOL: {ru:"Неизвестная версия стратегии",en:"Unknown strategy protocol"},
};
const at = (time: number | null) => time !== null && Number.isFinite(time) ?
  new Date(time).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "—";
const currency = (n: number) => "$" + n.toLocaleString("en-US", {maximumFractionDigits:2});

/** Trader-facing language is a projection of the existing immutable V168 verdict. */
const regimeLabel=(regime:V168ProtocolResult["regime"],ru:boolean)=>{
  if(regime==="UPTREND")return ru?"Восходящий":"Uptrend";
  if(regime==="DOWNTREND")return ru?"Нисходящий":"Downtrend";
  if(regime==="UNDETERMINED")return ru?"Без подтверждённого тренда":"No confirmed trend";
  return ru?"Нет подтверждённых данных":"Not verified";
};
const statusLabel=(result:V168ProtocolResult,ru:boolean)=>{
  if(result.status==="WITHHELD")return ru?"Данные не подтверждены":"Data not verified";
  if(result.status==="NO_TRADE")return ru?"Нет основания для входа":"No valid entry";
  return ru?"Гипотеза для проверки":"Research candidate";
};
const nextReview=(result:V168ProtocolResult,ru:boolean)=>{
  if(result.status==="WITHHELD")return ru
    ?"Нужно подтвердить источник, целостность истории и закрытие свечей. До этого любые выводы заблокированы."
    :"Verify the feed, complete candle history and closed-bar timestamps before using this result.";
  switch(result.reason){
    case "REGIME_NOT_UPTREND":return ru
      ?"Метод рассчитан на подтверждённый восходящий дневной тренд. Сейчас этот фильтр не пройден; дождитесь нового закрытого среза."
      :"This method requires a confirmed daily uptrend. The filter is not met; review again after new closed bars.";
    case "VOLATILITY_OUTSIDE_RESEARCH_RANGE":return ru
      ?"Проверьте изменение волатильности относительно цены. Пока она вне исследовательского диапазона модели."
      :"Monitor volatility relative to price; it currently falls outside the research model's limits.";
    case "NO_ADAPTIVE_TREND_CONFIRMATION":return ru
      ?"Модель ждёт закрытого 4H-восстановления выше EMA 20 с улучшением направления средней. Условия ещё не совпали."
      :"A closed 4h recovery above EMA 20 with a rising average is required; it has not been observed.";
    case "NO_CONFIRMED_BREAKOUT":return ru
      ?"Не подтверждено закрытие 4H выше предыдущего диапазона с достаточным объёмом. Пробой пока не доказан."
      :"A closed 4h bar above the prior range with sufficient volume is needed. Breakout remains unconfirmed.";
    case "CANDIDATE_FOR_RESEARCH_ONLY":return ru
      ?"Следующий этап — независимая проверка истории, издержек и forward-наблюдений. Это ещё не разрешение торговать."
      :"Next: independent history, transaction costs and forward validation. This is not permission to trade.";
    default:return ru
      ?"Пересмотрите источник и условия модели после следующей подтверждённой закрытой свечи."
      :"Review the source and the strategy conditions after the next verified closed bar.";
  }
};

export function VetoChartsV168StrategyResearch({results,ru,receipts}:{
  results: readonly V168ProtocolResult[]; ru:boolean;
  receipts?: readonly V170ResearchReceipt[];
}) {
  // A local downloadable receipt is not an owner-scoped durable Decision Memory.
  const download=(packet:V170ResearchReceipt)=>{
    const blob=new Blob([JSON.stringify(packet,null,2)],{type:"application/json"});
    const href=URL.createObjectURL(blob);
    const anchor=document.createElement("a");
    anchor.href=href;
    anchor.download="veto-research-"+packet.registryId.toLowerCase()+"-"+packet.input.asOf+".json";
    document.body.appendChild(anchor);
    anchor.click();anchor.remove();
    window.setTimeout(()=>URL.revokeObjectURL(href),1500);
  };
  const [selected,setSelected]=useState<V168ProtocolResult["protocol"]>("ADAPTIVE_TREND");
  const active=results.find(result=>result.protocol===selected)??results[0]??null;
  const receipt=active?receipts?.find(item=>item.evaluation.protocol===active.protocol)??null:null;
  const isCandidate=active?.status==="RESEARCH_CANDIDATE";
  const isVerified=active?.status!=="WITHHELD";
  const volatility=active?.fourHourAtr14!=null&&active.observationClose!=null&&active.observationClose>0
    ?active.fourHourAtr14/active.observationClose*100:null;
  const stages=active?[
    {label:ru?"Свечи":"Candles",ok:isVerified},
    {label:ru?"Тренд":"Trend",ok:isVerified&&active.regime==="UPTREND"},
    {label:active.protocol==="ADAPTIVE_TREND"?(ru?"Импульс":"Momentum"):
      (ru?"Пробой":"Breakout"),ok:isCandidate},
  ]:[];
  const title=(result:V168ProtocolResult)=>result.protocol==="ADAPTIVE_TREND"
    ?(ru?"Адаптивный тренд":"Adaptive trend")
    :(ru?"Подтверждённый пробой":"Confirmed breakout");
  const symbol=active?.instrumentId.includes(":ETH")?"ETH":"BTC";

  return <section className="v168-strategy-research v190-strategy-desk"
    aria-label={ru?"Стратегии VETO":"VETO strategies"}
    data-v168-strategy-research data-v190-integrated-strategies>
    <div className="v190-strategy-heading">
      <div className="v190-strategy-heading-main">
        <span className="v190-brand-mark" aria-hidden="true"><Activity size={17}/></span>
        <div><span className="v190-brand-label">VETO <i>/</i> {ru?"СТРАТЕГИИ":"STRATEGIES"}</span>
          <strong>{ru?"Анализ стратегий":"Strategy analysis"}</strong></div>
      </div>
      <span className="v190-market-badge">{symbol} <span>·</span> 1D / 4H</span>
    </div>
    {!results.length?<div className="v168-research-empty v190-research-empty" role="status">
      {ru?"Проверка ещё не завершена. Обновите источник рыночных данных.":
        "The review has not completed. Refresh market data."}
    </div>:<>
      <div className="v190-strategy-tabs" role="tablist" aria-label={ru?"Выбор стратегии":"Choose strategy"}>
        {results.map(result=><button type="button" role="tab"
          key={result.protocol}
          id={"v190-tab-"+result.protocol}
          aria-selected={active?.protocol===result.protocol}
          aria-controls="v190-strategy-details"
          data-active={active?.protocol===result.protocol}
          onClick={()=>setSelected(result.protocol)}>
          <span className="v190-tab-icon">{result.protocol==="ADAPTIVE_TREND"
            ?<TrendingUp size={18}/>:<Target size={18}/>}</span>
          <span className="v190-tab-copy"><strong>{title(result)}</strong>
            <small>{statusLabel(result,ru)}</small></span>
          <span className="v190-tab-status" data-status={result.status} aria-hidden="true"/>
        </button>)}
      </div>
      {active&&<article className="v190-strategy-panel"
        id="v190-strategy-details" role="tabpanel"
        aria-labelledby={"v190-tab-"+active.protocol}
        data-v168-status={active.status} data-v188-trader-card data-v190-strategy-panel>
        <div className="v190-decision-row">
          <div>
            <span className="v190-field-label">{ru?"ОЦЕНКА УСЛОВИЙ":"CONDITION ASSESSMENT"}</span>
            <strong data-v190-system-verdict>{statusLabel(active,ru)}</strong>
            <p>{labels[active.reason]?.[ru?"ru":"en"]??"—"}</p>
          </div>
          <span className="v190-state-badge" data-v188-research-state data-status={active.status}>
            {active.status==="WITHHELD"?(ru?"ПРОВЕРКА":"VERIFY"):
              active.status==="NO_TRADE"?(ru?"ЖДАТЬ":"WAIT"):
              (ru?"ГИПОТЕЗА":"CANDIDATE")}</span>
        </div>
        <div className="v190-proof-track" aria-label={ru?"Этапы проверки":"Verification stages"}>
          {stages.map((stage,index)=><div key={stage.label} className="v190-proof-step"
            data-verified={stage.ok}>
            <span aria-hidden="true">{stage.ok?<Check size={12}/>:index+1}</span>
            <small>{stage.label}</small>
          </div>)}
        </div>
        <div className="v190-data-strip">
          <div><span>{ru?"РЕЖИМ":"REGIME"}</span><strong>{regimeLabel(active.regime,ru)}</strong></div>
          <div><span>{ru?"ЗАКРЫТИЕ":"CLOSE"}</span><strong>
            {active.observationClose===null?"—":formatVetoPrice(active.observationClose)}</strong></div>
          <div><span>{ru?"ATR / ЦЕНА":"ATR / PRICE"}</span><strong>
            {volatility===null?"—":volatility.toFixed(2)+"%"}</strong></div>
        </div>
        <div className="v190-reason">
          <span>{isCandidate?(ru?"ЧТО ДАЛЬШЕ":"NEXT REVIEW"):
            (ru?"ПОЧЕМУ ЖДЁМ":"WHY WAIT")}</span>
          <p>{nextReview(active,ru)}</p>
        </div>
        {active.sizing&&<div className="v168-risk-summary v190-risk-summary">
          <span>{ru?"Расчётный размер позиции — не ордер":"Illustrative position limit — not an order"}</span>
          <strong>{currency(active.sizing.estimatedNotionalUsd)}</strong>
          <small>{ru?"Модельные издержки":"Modeled costs"}:
            {" "}{active.sizing.modeledRoundTripCostBps.toFixed(0)} bps</small>
        </div>}
        <details className="v188-evidence-details v190-evidence-details"
          data-v188-evidence-details>
          <summary><span>{ru?"Методика и подтверждающие данные":"Method and evidence"}</span>
            <ChevronDown size={16} aria-hidden="true"/></summary>
          <div className="v188-evidence-body">
            <dl className="v168-facts">
              <div><dt>{ru?"Режим рынка":"Market regime"}</dt><dd>{active.regime??"—"}</dd></div>
              <div><dt>{ru?"Закрытие 4H":"4H close"}</dt><dd>{at(active.fourHourClosedAt)}</dd></div>
              <div><dt>{ru?"Наблюдаемая цена":"Observed close"}</dt>
                <dd>{active.observationClose===null?"—":formatVetoPrice(active.observationClose)}</dd></div>
              <div><dt>{ru?"ATR 14":"ATR 14"}</dt>
                <dd>{active.fourHourAtr14===null?"—":formatVetoPrice(active.fourHourAtr14)}</dd></div>
              <div><dt>{ru?"Модельная граница отмены":"Model invalidation"}</dt>
                <dd>{active.invalidationReference===null?"—":formatVetoPrice(active.invalidationReference)}</dd></div>
              <div><dt>{ru?"Инструмент и площадка":"Source instrument"}</dt>
                <dd className="v168-source-id">{active.instrumentId}</dd></div>
            </dl>
            <div className="v170-local-proof" data-v170-local-proof>
              <div>
                <small>{ru?"Локальный паспорт · SHA-256":"Local receipt · SHA-256"}</small>
                <strong>{receipt?receipt.decisionId:"—"}</strong>
                <span>{receipt?(ru?"Локальная проверка целостности; не сохранено на сервере.":
                  "Local integrity only; not server-persisted.")
                  :(ru?"Паспорт недоступен.":"No receipt available.")}</span>
              </div>
              {receipt&&<button type="button" onClick={()=>download(receipt)}>
                {ru?"Экспорт JSON":"Export JSON"}</button>}
            </div>
            <p className="v188-method-code">{ru?"Версия методики":"Protocol version"}: {active.version}</p>
          </div>
        </details>
      </article>}
    </>}
    <div className="v190-strategy-footer">
      <span><ShieldCheck size={13}/>{ru?"Исследование, не торговый ордер":"Research, not an order"}</span>
      <a href="/account?view=quant">{ru?"Лаборатория стратегий":"Strategy Lab"}
        <ArrowUpRight size={15}/></a>
    </div>
  </section>;
}
