/** A read-only, optional research lens. Never mount as trade admission or feed it synthetic candles. */
import type { V168ProtocolResult, V168Reason } from "@/domain/veto-charts-v168-strategy-research";
import { formatVetoPrice } from "@/domain/veto-price-format";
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
  return <section className="v168-strategy-research"
    aria-label={ru?"VETO лаборатория стратегий":"VETO strategy research"} data-v168-strategy-research>
    <header className="v168-strategy-header">
      <div><span className="v168-eyebrow">VETO / STRATEGY PROOF DESK</span>
        <h3>{ru?"Исследование стратегий":"Strategy research"}</h3>
        <p>{ru?"Только закрытые свечи · 1D + 4H":"Closed candles only · 1D + 4H"}</p>
      </div>
      <span className="v168-badge">{ru?"ИССЛЕДОВАНИЕ":"RESEARCH"}</span>
    </header>
    {!results.length?<div className="v168-research-empty" role="status">
      {ru?"Проверенных результатов исследования пока нет. Ничего не дорисовываем.":
        "No verified research readout yet. Missing data is never synthesized."}
    </div>:<div className="v168-strategy-grid">
      {results.map((result,index)=>{
        const receipt=receipts?.find(item=>item.evaluation.protocol===result.protocol)??null;
        const candidate=result.status==="RESEARCH_CANDIDATE";
        const eligible=result.status!=="WITHHELD";
        return <article className="v168-strategy-card v188-strategy-card" key={result.protocol}
          data-v168-status={result.status} data-v188-trader-card>
          <div className="v188-card-heading">
            <span className="v188-card-number">{ru?"МЕТОД":"METHOD"} {String(index+1).padStart(2,"0")} / 02</span>
            <span className="v168-state" data-v188-research-state>
              {result.status==="WITHHELD"?"WITHHELD":
                result.status==="NO_TRADE"?"NO TRADE":"RESEARCH ONLY"}
            </span>
          </div>
          <div className="v188-card-title">
            <h4>{result.protocol==="ADAPTIVE_TREND"?"Adaptive Trend":"Confirmed Breakout"}</h4>
            <p>{result.protocol==="ADAPTIVE_TREND"
              ?(ru?"Проверка тренда и возврата импульса":"Trend and momentum recovery review")
              :(ru?"Проверка пробоя диапазона и объёма":"Range breakout and volume review")}</p>
          </div>
          <div className="v188-verdict" role="status" data-v188-verdict={result.status}>
            <span>{ru?"ВЫВОД VETO":"VETO VERDICT"}</span>
            <strong>{statusLabel(result,ru)}</strong>
            <p className="v168-explanation">{labels[result.reason]?.[ru?"ru":"en"]??"—"}</p>
          </div>
          <dl className="v188-key-facts">
            <div><dt>{ru?"Режим рынка":"Market regime"}</dt>
              <dd>{regimeLabel(result.regime,ru)}</dd></div>
            <div><dt>{ru?"Последняя цена закрытия":"Observed close"}</dt>
              <dd>{result.observationClose===null?"—":formatVetoPrice(result.observationClose)}</dd></div>
          </dl>
          <div className="v188-next-check">
            <span>{candidate?(ru?"ЧТО ЕЩЁ НУЖНО ДОКАЗАТЬ":"WHAT STILL NEEDS PROOF")
              :eligible?(ru?"ПОЧЕМУ СЕЙЧАС ЖДЁМ":"WHY WE WAIT")
              :(ru?"ЧТО НЕОБХОДИМО ПРОВЕРИТЬ":"REQUIRED VERIFICATION")}</span>
            <p>{nextReview(result,ru)}</p>
          </div>
          {result.sizing&&<div className="v168-risk-summary">
            <span>{ru?"Модельный предел позиции, не ордер":"Illustrative position ceiling, not an order"}</span>
            <strong>{currency(result.sizing.estimatedNotionalUsd)}</strong>
            <small>{ru?"Расчётные издержки":"Modeled round-trip costs"}:
              {" "}{result.sizing.modeledRoundTripCostBps.toFixed(0)} bps ·
              {" "}{ru?"Исключены гэпы и реальные риски исполнения":"Gap and live execution risk excluded"}</small>
          </div>}
          <details className="v188-evidence-details" data-v188-evidence-details>
            <summary>{ru?"Данные, методика и экспорт исследования":"Evidence, method and export"}
              <span aria-hidden="true">+</span></summary>
            <div className="v188-evidence-body">
              <dl className="v168-facts">
                <div><dt>{ru?"Рыночный режим":"Regime"}</dt>
                  <dd>{result.regime??"—"}</dd></div>
                <div><dt>{ru?"Закрытие 4H":"4H closed"}</dt>
                  <dd>{at(result.fourHourClosedAt)}</dd></div>
                <div><dt>{ru?"Наблюдаемая цена":"Observed close"}</dt>
                  <dd>{result.observationClose===null?"—":formatVetoPrice(result.observationClose)}</dd></div>
                <div><dt>{ru?"ATR 14 · 4H":"ATR 14 · 4H"}</dt>
                  <dd>{result.fourHourAtr14===null?"—":formatVetoPrice(result.fourHourAtr14)}</dd></div>
                <div><dt>{ru?"Модельная граница отмены":"Model invalidation"}</dt>
                  <dd>{result.invalidationReference===null?"—":formatVetoPrice(result.invalidationReference)}</dd></div>
                <div><dt>{ru?"Источник и инструмент":"Source instrument"}</dt>
                  <dd className="v168-source-id">{result.instrumentId}</dd></div>
              </dl>
              <div className="v170-local-proof" data-v170-local-proof>
                <div>
                  <small>{ru?"Технический паспорт · SHA-256":"Technical receipt · SHA-256"}</small>
                  <strong>{receipt?receipt.decisionId:"—"}</strong>
                  <span>{receipt
                    ?(ru?"Подтверждена локальная целостность; не сохранено на сервере.":
                        "Local integrity only; not server-persisted.")
                    :(ru?"Паспорт недоступен. Результат не зарегистрирован.":
                        "No receipt. Research not registered.")}</span>
                </div>
                {receipt&&<button type="button" onClick={()=>download(receipt)}>
                  {ru?"Экспорт JSON":"Export JSON"}
                </button>}
              </div>
              <p className="v188-method-code">{ru?"Версия методики":"Protocol version"}: {result.version}</p>
            </div>
          </details>
          <footer>{ru?
            "Исследовательская оценка, не торговый сигнал. Доходность не подтверждена.":
            "Research readout, not an order signal. Profitability has not been established."}</footer>
        </article>})}
    </div>}
  </section>;
}
