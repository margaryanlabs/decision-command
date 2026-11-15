/** A read-only, optional research lens. Never mount as trade admission or feed it synthetic candles. */
import type { V168ProtocolResult, V168Reason } from "@/domain/veto-charts-v168-strategy-research";
import { formatVetoPrice } from "@/domain/veto-price-format";
import {Activity,ArrowUpRight,Check,ChevronDown,Flame,ScanLine,ShieldCheck,Target,TrendingUp,Zap} from "lucide-react";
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
  const candidates=results.filter(result=>result.status==="RESEARCH_CANDIDATE").length;
  const verified=results.filter(result=>result.status!=="WITHHELD").length;
  const marketLabel=results[0]?.instrumentId.includes(":ETH")?"ETH":"BTC";
  const summary=results.length===0
    ?(ru?"Выберите рынок для проверки":"Choose a market to review")
    :candidates>0
      ?(ru?"Есть гипотеза для проверки":"A hypothesis worth testing")
      :verified>0
        ?(ru?"Сейчас важнее сохранить дисциплину.":"Discipline comes first.")
        :(ru?"Сначала проверим данные.":"Verify data first.");
  return <section className="v168-strategy-research v189-strategy-research"
    aria-label={ru?"VETO лаборатория стратегий":"VETO strategy research"}
    data-v168-strategy-research data-v189-research-redesign>
    <div className="v189-hero">
      <div className="v189-hero-text">
        <span className="v189-super"><span className="v189-live-mark" aria-hidden="true"/>
          VETO <i>/</i> {ru?"АНАЛИТИКА СТРАТЕГИЙ":"STRATEGY INTELLIGENCE"}</span>
        <h3>{ru?"Меньше шума.":"Less noise."}<span>{ru?"Больше контроля.":"More control."}</span></h3>
        <p>{ru?"Две реальные исследовательские модели. Мы проверяем закрытые свечи, условия входа и причины ожидания — без подмены результата прогнозами.":
          "Two actual research protocols. Verified closed bars, entry conditions and the reasons to wait — without fabricated predictions."}</p>
        <div className="v189-hero-tags">
          <span><Activity size={13}/>{marketLabel} · 1D / 4H</span>
          <span><ShieldCheck size={13}/>{ru?"Закрытые свечи":"Closed bars"}</span>
        </div>
      </div>
      <div className="v189-hero-symbol" aria-hidden="true">
        <span className="v189-symbol-ring v189-ring-outer"/>
        <span className="v189-symbol-ring v189-ring-inner"/>
        <span className="v189-symbol-core">V</span>
        <span className="v189-symbol-scan"/>
      </div>
    </div>
    <div className="v189-research-overview">
      <div className="v189-overview-icon"><ScanLine size={21}/></div>
      <div className="v189-overview-copy">
        <span>{ru?"ОЦЕНКА VETO":"VETO ASSESSMENT"}</span>
        <strong>{summary}</strong>
        <small>{verified>0?(ru?"Рынок оценён по проверенным закрытым свечам.":"Review based on verified closed bars.")
          :(ru?"Данные ещё не прошли проверку.":"Evidence has not passed validation.")}</small>
      </div>
      <div className="v189-overview-counters">
        <div><strong>{results.length}</strong><span>{ru?"модели":"models"}</span></div>
        <div><strong>{candidates}</strong><span>{ru?"гипотезы":"candidates"}</span></div>
      </div>
    </div>
    <div className="v189-section-caption">
      <div>
        <span>{ru?"СТРАТЕГИИ / ФАКТИЧЕСКИЙ РЕЗУЛЬТАТ":"STRATEGIES / OBSERVED RESULTS"}</span>
        <h4>{ru?"Что проверяет каждая стратегия":"What each strategy checks"}</h4>
      </div>
      <span className="v189-section-counter">{String(results.length).padStart(2,"0")} / 02</span>
    </div>
    {!results.length?<div className="v168-research-empty" role="status">
      {ru?"Проверенный результат ещё не получен. Выберите BTC или ETH и обновите источник.":
        "No verified readout yet. Choose BTC or ETH and refresh the source."}
    </div>:<div className="v168-strategy-grid v189-strategy-grid">
      {results.map((result,index)=>{
        const receipt=receipts?.find(item=>item.evaluation.protocol===result.protocol)??null;
        const candidate=result.status==="RESEARCH_CANDIDATE";
        const eligible=result.status!=="WITHHELD";
        const trendOk=result.regime==="UPTREND";
        const triggerOk=candidate;
        const volPercent=result.fourHourAtr14!==null&&result.observationClose!==null&&result.observationClose>0
          ?result.fourHourAtr14/result.observationClose*100:null;
        const volumeWidth=volPercent!==null?Math.min(100,Math.max(0,volPercent/8*100)):0;
        const trend=result.protocol==="ADAPTIVE_TREND";
        const stages=[
          {label:ru?"Свечи":"Candles",ok:eligible},
          {label:ru?"Тренд":"Trend",ok:eligible&&trendOk},
          {label:ru?(trend?"Возврат EMA":"Пробой"):(trend?"EMA recovery":"Breakout"),ok:triggerOk},
        ];
        return <article className="v168-strategy-card v188-strategy-card v189-strategy-card" key={result.protocol}
          data-v168-status={result.status} data-v188-trader-card data-v189-strategy-card>
          <div className="v189-card-head">
            <div className="v189-card-identity">
              <span className="v189-card-logo">{trend?<TrendingUp size={24}/>:<Target size={24}/>}</span>
              <div>
                <span className="v188-card-number">{ru?"СТРАТЕГИЯ":"STRATEGY"} {String(index+1).padStart(2,"0")}</span>
                <h4>{trend?(ru?"Адаптивный тренд":"Adaptive Trend")
                  :(ru?"Подтверждённый пробой":"Confirmed Breakout")}</h4>
              </div>
            </div>
            <span className="v168-state v189-status" data-v188-research-state>
              <span className="v189-status-dot" aria-hidden="true"/>
              {result.status==="WITHHELD"?(ru?"ПРОВЕРКА":"VERIFY"):
                result.status==="NO_TRADE"?(ru?"ОЖИДАНИЕ":"WAIT"):(ru?"ГИПОТЕЗА":"RESEARCH")}
            </span>
          </div>
          <p className="v189-card-subtitle">{trend?(ru?"Тренд · средние · возврат импульса":
            "Trend · moving averages · recovery")
            :(ru?"Уровни · закрытие свечи · объём":
              "Levels · candle close · volume")}</p>
          <div className="v189-evidence-track" aria-label={ru?"Этапы проверки":"Verification stages"}>
            {stages.map((stage,j)=><div className="v189-track-step" data-passed={stage.ok} key={stage.label}>
              <span>{stage.ok?<Check size={13}/>:String(j+1)}</span>
              <small>{stage.label}</small>
            </div>)}
          </div>
          <div className="v188-verdict v189-verdict" role="status" data-v188-verdict={result.status}>
            <span className="v189-verdict-kicker"><Zap size={15}/>
              {ru?"РЕШЕНИЕ СИСТЕМЫ":"SYSTEM VERDICT"}</span>
            <strong>{statusLabel(result,ru)}</strong>
            <p className="v168-explanation">{labels[result.reason]?.[ru?"ru":"en"]??"—"}</p>
          </div>
          <dl className="v188-key-facts v189-fact-grid">
            <div><dt>{ru?"РЕЖИМ РЫНКА":"MARKET REGIME"}</dt>
              <dd>{regimeLabel(result.regime,ru)}</dd></div>
            <div><dt>{ru?"ЗАКРЫТИЕ 4H":"4H CLOSE"}</dt>
              <dd>{result.observationClose===null?"—":formatVetoPrice(result.observationClose)}</dd></div>
          </dl>
          {volPercent!==null&&<div className="v189-volatility">
            <div className="v189-vol-head"><span>{ru?"Волатильность · ATR / цена":"Volatility · ATR / close"}</span>
              <strong>{volPercent.toFixed(2)}%</strong></div>
            <div className="v189-vol-rail" role="meter" aria-label={ru?"Волатильность ATR к цене":"ATR relative to close"}
              aria-valuemin={0} aria-valuemax={8} aria-valuenow={Math.min(8,volPercent)}>
              <span style={{width:volumeWidth+"%"}}/></div>
            <small>{ru?"Шкала 0–8%; не оценка уверенности":"0–8% scale; not a confidence score"}</small>
          </div>}
          <div className="v188-next-check v189-next-check">
            <span><Flame size={15}/>{candidate?(ru?"ЧТО ПРОВЕРИТЬ ДАЛЬШЕ":"NEXT RESEARCH STEP")
              :eligible?(ru?"ЧТО НЕ ПРОШЛО ПРОВЕРКУ":"WHAT BLOCKS THE SETUP")
              :(ru?"ПОЧЕМУ НУЖНА ПРОВЕРКА":"WHY VERIFICATION IS NEEDED")}</span>
            <p>{nextReview(result,ru)}</p>
          </div>
          {result.sizing&&<div className="v168-risk-summary">
            <span>{ru?"Модельный предел позиции, не ордер":"Illustrative position ceiling, not an order"}</span>
            <strong>{currency(result.sizing.estimatedNotionalUsd)}</strong>
            <small>{ru?"Расчётные издержки":"Modeled round-trip costs"}: {" "}
              {result.sizing.modeledRoundTripCostBps.toFixed(0)} bps ·
              {" "}{ru?"Гэп и реальное исполнение не учтены":"Gap and execution risk excluded"}</small>
          </div>}
          <details className="v188-evidence-details" data-v188-evidence-details>
            <summary><strong>{ru?"Методика и доказательства":"Method and evidence"}</strong>
              <ChevronDown size={16} aria-hidden="true"/></summary>
            <div className="v188-evidence-body">
              <dl className="v168-facts">
                <div><dt>{ru?"Рыночный режим":"Regime"}</dt><dd>{result.regime??"—"}</dd></div>
                <div><dt>{ru?"Закрытие 4H":"4H closed"}</dt><dd>{at(result.fourHourClosedAt)}</dd></div>
                <div><dt>{ru?"Наблюдаемая цена":"Observed close"}</dt><dd>{result.observationClose===null?"—":formatVetoPrice(result.observationClose)}</dd></div>
                <div><dt>{ru?"ATR 14 · 4H":"ATR 14 · 4H"}</dt><dd>{result.fourHourAtr14===null?"—":formatVetoPrice(result.fourHourAtr14)}</dd></div>
                <div><dt>{ru?"Граница отмены":"Model invalidation"}</dt><dd>{result.invalidationReference===null?"—":formatVetoPrice(result.invalidationReference)}</dd></div>
                <div><dt>{ru?"Источник":"Source instrument"}</dt><dd className="v168-source-id">{result.instrumentId}</dd></div>
              </dl>
              <div className="v170-local-proof" data-v170-local-proof>
                <div>
                  <small>{ru?"Паспорт · SHA-256":"Receipt · SHA-256"}</small>
                  <strong>{receipt?receipt.decisionId:"—"}</strong>
                  <span>{receipt?(ru?"Локальная проверка целостности. Не сохранено на сервере.":
                    "Local integrity record only; not server-persisted.")
                    :(ru?"Паспорт недоступен. Результат не зарегистрирован.":"No registered receipt.")}</span>
                </div>
                {receipt&&<button type="button" onClick={()=>download(receipt)}>
                  {ru?"Экспорт JSON":"Export JSON"}</button>}
              </div>
              <p className="v188-method-code">{ru?"Версия методики":"Protocol version"}: {result.version}</p>
            </div>
          </details>
          <footer>{ru?"Виртуальное исследование. Не торговый сигнал и не обещание доходности.":
            "Research only. Not an order signal or promise of returns."}</footer>
        </article>;
      })}
    </div>}
    <a className="v189-strategy-library-link" href="/account?view=quant">
      <span className="v189-library-icon"><ArrowUpRight size={20}/></span>
      <span><strong>{ru?"Все стратегии — в лаборатории":"Explore the full strategy lab"}</strong>
      <small>{ru?"Серверные Paper-стратегии, реальные наблюдения и результаты":
        "Open Strategy Lab for recorded server Paper strategy outcomes"}</small></span>
      <ArrowUpRight size={19}/>
    </a>
  </section>;
}
