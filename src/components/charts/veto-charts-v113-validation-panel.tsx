/** Real Hyperliquid OHLCV research, no trade execution. */
import {useEffect,useRef,useState} from "react";
import {Activity,AlertTriangle,ArrowRight,CheckCircle2,FlaskConical,RefreshCw,ShieldCheck} from "lucide-react";
import {fetchCandles} from "@/data/market/market-intelligence";
import {fetchHyperliquidFundingHistory} from "@/data/market/hyperliquid-funding-history";
import {VALIDATION_COST_PRESETS,validateStrategies,type ValidationReport,
 type ValidationReadout} from "@/domain/veto-charts-v113-validation";
import {buildVetoProofDesk} from "@/domain/veto-proof-desk";
import {CHARTS_RESEARCH_STRATEGIES,HISTORICAL_STRATEGY_LABELS as labels,
 canResearchDonchian} from "@/domain/veto-charts-strategy-registry";
import {createStrategyDatasetReceipt,buildStrategyResearchPassport,
 type StrategyResearchPassport} from "@/domain/veto-charts-strategy-passport";
import {VetoChartsStrategyPassport} from "./veto-charts-strategy-passport";
import "./veto-charts-v113-validation.css";
type Coin="BTC"|"ETH"|"SOL";
type Interval="1h"|"4h";
type Preset=keyof typeof VALIDATION_COST_PRESETS;
type FundingMode="assumed"|"historical";
const fmt=(n:number|null|undefined)=>n!==null&&n!==undefined&&Number.isFinite(n)?n.toFixed(2):"—";
const day=(ms:number|null)=>ms===null?"—":new Date(ms).toLocaleDateString("ru-RU",
 {timeZone:"UTC",day:"2-digit",month:"short",year:"numeric"});
const reasons:Record<string,string>={
 CORRUPT_OR_GAPPED_OHLCV:"История биржи неполная или повреждена. Расчёт остановлен.",
 NEED_280_CONSECUTIVE_COMPLETED_BARS:"Необходимо 280 последовательных закрытых свечей.",
 INSUFFICIENT_FORWARD_WINDOWS:"Недостаточно данных для трёх последовательных тестовых окон.",
 UNSUPPORTED_RESEARCH_ASSET:"Выбранный рынок пока не поддерживается.",
 INVALID_COST_ASSUMPTIONS:"Некорректный сценарий издержек.",
 FUNDING_SOURCE_GAP:"История funding неполная. Расчёт остановлен, пропуски не заполняются нулём.",
 INVALID_FUNDING_RANGE:"История funding выходит за допустимый период.",
 INVALID_FUNDING_SOURCE:"Некорректные исторические ставки funding.",
};
function Result({r}:{r:ValidationReadout}){
 return <article className="vc113-result">
  <header><div><small>HISTORICAL / CANDLE PROXY</small><h5>{labels[r.strategy]}</h5></div>
   <span className="vc113-evidence">{r.closedTrades>=30?"30+ закрытий":"Малая выборка"}</span></header>
  <div className="vc113-numbers">
   <div><small>Среднее 3 окон</small><strong data-negative={r.meanFoldReturnPct<0}>
    {r.meanFoldReturnPct>=0?"+":""}{fmt(r.meanFoldReturnPct)}%</strong></div>
   <div><small>Макс. просадка</small><strong>{fmt(r.maxDrawdownPct)}%</strong></div>
   <div><small>Сделки</small><strong>{r.closedTrades}</strong></div>
   <div><small>Положительные окна</small><strong>{r.positiveFolds}/3</strong></div>
  </div>
  <div className="vc113-folds">{r.folds.map(f=><div key={f.index}>
   <span>Окно {f.index}<small>{day(f.startAt)} — {day(f.endAt)}</small></span>
   <strong data-negative={f.returnPct<0}>{f.returnPct>=0?"+":""}{fmt(f.returnPct)}%</strong>
   <span>{f.trades} сделок · DD {fmt(f.maxDrawdownPct)}%{f.halted?" · Risk stop":""}</span>
  </div>)}</div>
  <p className="vc113-details">Затраты по модели: комиссии $ {fmt(r.feesUsd)},
   проскальзывание ~$ {fmt(r.slippageUsd)}, оценка funding $ {fmt(r.estimatedFundingUsd)}.
   {r.winRatePct!==null?" Доля прибыльных сделок "+fmt(r.winRatePct)+"%.":" Недостаточно сделок для показателя win rate."}</p>
 </article>;
}
export function VetoChartsValidationPanel(){
 const [coin,setCoin]=useState<Coin>("BTC");
 const [interval,setInterval]=useState<Interval>("4h");
 const [preset,setPreset]=useState<Preset>("base");
 const [fundingMode,setFundingMode]=useState<FundingMode>("assumed");
 const [includeDonchian,setIncludeDonchian]=useState(false);
 const [passport,setPassport]=useState<StrategyResearchPassport|null>(null);
 const [report,setReport]=useState<ValidationReport|null>(null);
 const [loading,setLoading]=useState(false),[error,setError]=useState("");
 const epoch=useRef(0),abortRef=useRef<AbortController|null>(null);
 useEffect(()=>()=>{epoch.current++;abortRef.current?.abort();},[]);
 const reset=()=>{++epoch.current;abortRef.current?.abort();setLoading(false);setError("");setReport(null);setPassport(null);};
 const run=async()=>{
  const n=++epoch.current;abortRef.current?.abort();
  const controller=new AbortController();abortRef.current=controller;
  setLoading(true);setError("");setReport(null);setPassport(null);
  const timeout=window.setTimeout(()=>controller.abort(),fundingMode==="historical"?30000:14000);
  try{
   // A candle that closes while transport is in flight may contain an earlier
   // partial snapshot. Keep the research cut-off fixed BEFORE requesting it.
   const now=Date.now();
   const history=await fetchCandles(coin,interval,480,controller.signal);
   if(epoch.current!==n)return;
   const closed=history.filter(bar=>bar.closeTime<now);
   const first=Math.max(200,Math.floor(closed.length*.5));
   // Only fetched when explicitly requested; no wallet/API credentials.
   const funding=fundingMode==="historical"&&closed.length>=280?
     {mode:"OBSERVED_RATES" as const,
      rates:await fetchHyperliquidFundingHistory(
       coin,closed[first]!.openTime,closed.at(-1)!.closeTime,controller.signal)}:
     {mode:"ASSUMED" as const};
   if(epoch.current!==n)return;
   const result=validateStrategies(history,{
    symbol:coin,interval,asOf:now,costs:VALIDATION_COST_PRESETS[preset],funding,
    includeDonchian:includeDonchian&&canResearchDonchian(coin,interval),
   });
   const receipt=result.status==="RESEARCH_ONLY"&&includeDonchian&&canResearchDonchian(coin,interval)?
    await createStrategyDatasetReceipt(history,{source:"HYPERLIQUID_PUBLIC_INFO",symbol:coin,interval,asOf:now}):null;
   const passport=receipt?await buildStrategyResearchPassport(result,receipt,{candles:history,funding}):null;
   if(epoch.current!==n)return;
   setPassport(passport);setReport(result);
  }catch(e){if(epoch.current===n)setError(controller.signal.aborted?
    "Запрос биржевой истории отменён или превысил ограничение времени.":
    e instanceof Error?e.message:"Не удалось получить свечи.");}
  finally{window.clearTimeout(timeout);
   if(epoch.current===n){setLoading(false);abortRef.current=null;}}
 };
 const proof=report?buildVetoProofDesk(report):null;
 const costs=VALIDATION_COST_PRESETS[preset];
 return <section className="vc113-validation" data-v113-validation-engine>
  <header className="vc113-header"><div><span><FlaskConical size={16}/> VETO / HISTORICAL VALIDATION</span>
   <h4>Strategy Validation Engine</h4>
   <p>Закрытые свечи Hyperliquid. Фиксированные правила, 3 непересекающихся временных окна,
    вход не раньше следующей свечи и консервативный учёт издержек.</p></div>
   <strong><ShieldCheck size={15}/> RESEARCH ONLY</strong></header>
  <details className="vc113-registry" data-charts-strategy-registry>
   <summary>Strategy Registry · 9 исследовательских гипотез</summary>
   <p>Одна адаптация доступна для исторической проверки. Остальные восемь остаются в исходной ветке.
    Ни одна не подключена к серверному исполнению.</p>
   <ul>{CHARTS_RESEARCH_STRATEGIES.map(spec=><li key={spec.id}>
    <strong>{spec.title}</strong> · {spec.researchStatus} · <code>{spec.version??"версия адаптации отсутствует"}</code>
   </li>)}</ul>
  </details>
  <div className="vc113-controls">
   <label>Рынок<select aria-label="Рынок" value={coin} onChange={e=>{setCoin(e.target.value as Coin);reset();}}>
    <option>BTC</option><option>ETH</option><option>SOL</option></select></label>
   <label>Период<select aria-label="Период" value={interval} onChange={e=>{setInterval(e.target.value as Interval);reset();}}>
    <option value="1h">1 час</option><option value="4h">4 часа</option></select></label>
   <label>Сценарий издержек<select aria-label="Сценарий издержек" value={preset} onChange={e=>{setPreset(e.target.value as Preset);reset();}}>
    <option value="base">Base</option><option value="stress">Stress</option><option value="extreme">Extreme</option>
   </select></label>
   <label>Источник funding<select aria-label="Источник funding" value={fundingMode}
    onChange={e=>{setFundingMode(e.target.value as FundingMode);reset();}}>
    <option value="assumed">Условная ставка</option>
    <option value="historical">История Hyperliquid (почасовая)</option>
   </select></label>
   <button type="button" disabled={loading} onClick={()=>void run()}><RefreshCw size={16}/>
    {loading?"Проверяем…":"Запустить проверку"}</button>
  </div>
  <label className="vc113-research-choice"><input type="checkbox" checked={includeDonchian}
    disabled={!canResearchDonchian(coin,interval)}
    onChange={e=>{setIncludeDonchian(e.target.checked);reset();}}/>
    Включить Donchian 20 · адаптация #754 · только BTC/ETH 1h
  </label>
  <div className="vc113-assumptions">
   <div><small>Комиссия за сторону</small><strong>{costs.feeBps} bps</strong></div>
   <div><small>Проскальзывание</small><strong>{costs.slippageBps} bps</strong></div>
   <div><small>Funding</small><strong>{fundingMode==="historical"?
    "Hyperliquid 1h":costs.fundingBpsPer8h+" bps / 8h"}</strong></div>
   <div><small>Риск</small><strong>45% капитала · DD 8%</strong></div>
  </div>
  <p className="vc113-note">Только Long/Flat. Stop-first при одновременном касании стопа и цели.
   Комиссия и проскальзывание — модельные допущения.
   В историческом режиме используются реальные почасовые ставки funding, но платежи
   оцениваются по номиналу входа без исторической цены оракула.
   Контрольная модель покупает один раз, затем удерживает долю капитала.</p>
  {error&&<p role="alert" className="vc113-error"><AlertTriangle size={16}/>{error}</p>}
  {loading&&<p role="status" className="vc113-loading"><Activity size={16}/>Получаем историю и считаем результаты…</p>}
  {report&&<div className="vc113-report">
   <div className="vc113-source"><div><small>ДАННЫЕ / COMPLETED CANDLES</small>
    <strong>{report.source.symbol} / {report.source.interval} · {report.source.bars} баров</strong>
    <span>{day(report.source.firstAt)} — {day(report.source.lastAt)}</span>
    <small>{report.fundingMethod==="OBSERVED_RATE_ESTIMATE"?
     "Наблюдённые почасовые ставки · "+report.fundingRateCount+" записей · оценка платежей":
     "Условная ставка из выбранного сценария"}</small></div>
    <strong>{report.status}</strong></div>
   {report.status==="RESEARCH_ONLY"?<>
   {proof?.state==="HISTORICAL_DESCRIPTIVE"&&<section className="vc118-proof" data-v118-proof-desk>
     <header><span>VETO / RELATIVE EVIDENCE</span><h5>Сравнение с контролем · BUY & HOLD</h5>
       <p>Те же три исторических окна и допущения об издержках. Разница выражена в процентных пунктах доходности окна, а не в доказанной альфе.</p></header>
     <div className="vc118-proof-grid">{proof.entries.map(row=><div key={row.strategy} className="vc118-proof-card" data-v118-proof-status={row.status}>
       <strong>{labels[row.strategy]}</strong>
       <span>С контролем: <b data-negative={row.meanDeltaVsControlPp<0}>{row.meanDeltaVsControlPp>=0?"+":""}{fmt(row.meanDeltaVsControlPp)} п.п.</b></span>
       <small>Лучше контроля: {row.betterThanControlFolds}/{row.matchedFolds} окон · {row.closedTrades} закрытий</small>
       <small>{row.status==="INSUFFICIENT_SAMPLE"?"Недостаточно закрытых сделок":
         row.status==="NO_CONTROL_ADVANTAGE"?"Среднее преимущество отсутствует":
         row.status==="MIXED_FOLDS"?"Разные результаты между окнами":
         "Только историческое описание — не сертификация"}</small>
     </div>)}</div>
     <p className="vc118-proof-boundary">Ни один результат не подтверждает прибыльность вне выборки. Параметры уже были известны при исследовании, и стратегия не зарегистрирована заранее для независимого future-теста. Real Trading заблокирован.</p>
   </section>}
   {proof?.state==="WITHHELD"&&<p className="vc113-error" data-v118-proof-withheld>
     <AlertTriangle size={16}/>Сопоставимое подтверждение с контролем отсутствует: {proof.reason}. Рейтинг не строится.</p>}

     <div className="vc113-results">{report.results.map(r=><Result key={r.strategy} r={r}/>)}</div>
     {passport&&<VetoChartsStrategyPassport passport={passport}/>}
     <div className="vc113-warning"><AlertTriangle size={19}/><p>
      <strong>Не доказательство альфы или пригодности для реальных денег.</strong>
      Это исторические свечные прототипы, НЕ точные копии серверного VP-01 с L2.
      Окна хронологически разделены, но стратегии не регистрировались до просмотра истории,
      нет независимой prospective-валидации, очереди ордеров и фактических выплат funding.
      Среднее по окнам не равно сложной суммарной доходности.</p></div>
    </>:<p className="vc113-error"><AlertTriangle size={16}/>{reasons[report.reason]??report.reason}</p>}
  </div>}
  {!report&&!loading&&!error&&<div className="vc113-empty">
   <Activity size={25}/><strong>Историческая проверка не запускалась</strong>
   <p>Выберите рынок, период, издержки и funding. Без биржевой истории прибыль не рисуется.</p></div>}
  <footer className="vc113-footer"><CheckCircle2 size={15}/>
   Исторические результаты отделены от настоящих серверных Paper-исполнений.
   <ArrowRight size={14}/> Real Trading выключен.</footer>
 </section>;
}
