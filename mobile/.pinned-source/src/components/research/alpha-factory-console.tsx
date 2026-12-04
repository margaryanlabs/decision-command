import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity, ArrowRight, ArrowUpRight, Ban, BarChart3, Clock3, Database,
  Download, FlaskConical, Microscope, Play, RefreshCcw, ShieldAlert, ShieldCheck, XCircle,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { useI18n } from "@/lib/i18n";
import { fetchAcademyPublicHistory } from "@/data/market/academy-public-history";
import { fetchBinanceAcademyHistory } from "@/data/market/academy-binance-history";
import {
  FACTORY_ASSETS, FACTORY_FEES_BPS, runFactoryBatch, exportFactoryEvidence,
  type FactoryBatch, type FactoryCoin, type FactoryVenue, type FactorySuccessfulRun,
} from "@/domain/alpha-factory-af01";
import "./alpha-factory-console.css";

const percentage=(n:number|null|undefined)=>typeof n==="number"&&Number.isFinite(n)?
  (n>=0?"+":"")+n.toFixed(2)+"%":"—";
const simple=(n:number|null|undefined,digits=4)=>typeof n==="number"&&Number.isFinite(n)?n.toFixed(digits):"—";
const isSuccess=(r:FactoryBatch["runs"][number]):r is FactorySuccessfulRun=>r.status==="RESEARCH_ONLY";
type Phase="IDLE"|"FETCHING"|"DONE"|"ERROR";
function Metric({label,value,caption,warning=false}:{label:string;value:string;caption:string;warning?:boolean}){
  return <div className="af01-metric" data-warning={warning}><span>{label}</span><strong>{value}</strong><small>{caption}</small></div>;
}
function ResearchStages({phase,ru}:{phase:Phase,ru:boolean}){
  const rows=[
    ["01","SOURCE",ru?"Публичная история":"Public historical feed"],
    ["02","FREEZE",ru?"Фиксированные гипотезы":"Precommitted models"],
    ["03","TRAIN",ru?"Отбор только на обучении":"Train-only selection"],
    ["04","HOLDOUT",ru?"Проверка на будущих барах":"Future unseen bars"],
    ["05","REVIEW",ru?"Ручная научная проверка":"Independent human review"],
  ] as const;
  return <div className="af01-stages" aria-label={ru?"Этапы исследовательской фабрики":"Research factory stages"}>
    {rows.map((s,i)=><div key={s[1]} data-complete={phase==="DONE"&&i<4}>
      <span>{s[0]}</span><div><strong>{s[1]}</strong><small>{s[2]}</small></div>
      <i/>
    </div>)}
  </div>;
}

export function AlphaFactoryConsole({embedded=false}:{embedded?:boolean}){
  const {locale}=useI18n();const ru=locale==="ru";
  const [venue,setVenue]=useState<FactoryVenue>("Hyperliquid");
  const [phase,setPhase]=useState<Phase>("IDLE");
  const [batch,setBatch]=useState<FactoryBatch|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [selected,setSelected]=useState<FactoryCoin>("BTC");
  const epoch=useRef(0);
  const abort=useRef<AbortController|null>(null);
  useEffect(()=>()=>{epoch.current++;abort.current?.abort()},[]);
  async function run(){
    if(phase==="FETCHING")return;
    const at=++epoch.current;
    abort.current?.abort();
    const controller=new AbortController();
    abort.current=controller;
    setPhase("FETCHING");setBatch(null);setError(null);
    try{
      const next=await runFactoryBatch(
        async(symbol,signal)=>venue==="Hyperliquid"
          ?fetchAcademyPublicHistory(symbol)
          :fetchBinanceAcademyHistory(symbol,signal),
        venue,controller.signal,
      );
      if(epoch.current!==at || controller.signal.aborted)return;
      setBatch(next);setPhase("DONE");
    }catch(e){
      if(epoch.current!==at || controller.signal.aborted)return;
      setPhase("ERROR");
      setError(e instanceof Error?e.message:String(e));
    }finally{if(epoch.current===at)abort.current=null;}
  }
  function stop(){
    epoch.current++;
    abort.current?.abort();abort.current=null;
    setPhase("IDLE");setBatch(null);setError(null);
  }
  function save(){
    if(!batch)return;
    try{
      const evidence=exportFactoryEvidence(batch);
      const file=new Blob([JSON.stringify(evidence,null,2)],{type:"application/json;charset=utf-8"});
      if(file.size>2_000_000)throw new Error("Research export exceeds 2MB");
      const url=URL.createObjectURL(file);
      const link=document.createElement("a");
      link.href=url;link.download="veto-alpha-factory-af01-"+batch.venue.replace(/[^a-z0-9]/gi,"-").toLowerCase()+".json";
      document.body.appendChild(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),1500);
    }catch(e){setError(e instanceof Error?e.message:"Research packet export failed");}
  }
  const ok=batch?.runs.filter(isSuccess)??[];
  const failed=batch?.runs.filter(r=>!isSuccess(r))??[];
  const active=ok.find(r=>r.symbol===selected)??ok[0]??null;
  const rows1=ok.map(r=>({symbol:r.symbol,baseline:r.discovery.baselineMAE,challenger:r.discovery.candidateMAE}));
  const rows2=ok.map(r=>({symbol:r.symbol,costed:r.walkforward.linkedOosReturnPct,passive:r.walkforward.linkedBenchmarkReturnPct,stress:r.walkforward.linkedDoubleFeeReturnPct}));
  return <section id="alpha-factory" className={"af01"+(embedded?" af01--embedded":"")} aria-label="VETO Alpha Factory AF-01">
    <div className="af01-top">
      <div className="af01-top__copy">
        <div className="af01-kicker"><FlaskConical size={16}/> VETO / ALPHA FACTORY / EXPERIMENT 001</div>
        <h2>{ru?"Гипотезы — под проверку.":"Put hypotheses to work."}<br/><em>{ru?"Данные — против ожиданий.":"Let evidence decide."}</em></h2>
        <p>{ru
          ?"Одна кнопка запускает пакет воспроизводимых исследований BTC, ETH и SOL на реальных публичных почасовых свечах. Два заранее зафиксированных протокола, независимые результаты и честный отказ от неподтверждённой альфы."
          :"One click runs a reproducible BTC/ETH/SOL batch on public hourly perpetual candles. Two frozen protocols, separate validation metrics, and no fake claims of alpha."}</p>
      </div>
      <div className="af01-overview">
        <div className="af01-overview__top"><span>AF-01 / MISSION STATUS</span><span className={"af01-status is-"+phase.toLowerCase()}>{phase==="IDLE"?"READY TO RUN":phase==="FETCHING"?"FETCHING PUBLIC BARS":phase==="DONE"?"RESEARCH COMPLETED":"RESEARCH ERROR"}</span></div>
        <ResearchStages phase={phase} ru={ru}/>
        <div className="af01-overview__foot"><ShieldCheck size={15}/>{ru?"Лишь локальное исследование · без ключей · без ордеров":"Local research only · no API keys · no orders"}</div>
      </div>
    </div>
    <div className="af01-controls">
      <div className="af01-venue">
        <span>{ru?"ПУБЛИЧНАЯ БИРЖА":"PUBLIC SOURCE"}</span>
        <div role="group" aria-label={ru?"Выберите публичную биржу":"Choose public market data source"}>
          {(["Hyperliquid","Binance USDⓈ-M"] as const).map(item=><button key={item} type="button" disabled={phase==="FETCHING"} aria-pressed={venue===item} onClick={()=>{setVenue(item);setBatch(null);setPhase("IDLE");setError(null);}}>{item}</button>)}
        </div>
      </div>
      <div className="af01-venue">
        <span>{ru?"ФИКСИРОВАННАЯ ВСЕЛЕННАЯ":"FIXED ASSETS"}</span>
        <strong>BTC · ETH · SOL <small>1H PERPETUAL</small></strong>
      </div>
      <div className="af01-actions">
        {phase==="FETCHING"?<button type="button" onClick={stop} className="af01-stop"><Ban size={15}/>{ru?"Остановить":"Cancel batch"}</button>:
          <button type="button" onClick={()=>void run()} className="af01-run"><Play size={16}/>{phase==="DONE"?(ru?"Пересчитать":"Run again"):(ru?"Запустить три исследования":"Run three experiments")}<ArrowRight size={15}/></button>}
        {batch&&<button type="button" onClick={save} className="af01-export"><Download size={15}/>{ru?"Экспорт JSON":"Export evidence JSON"}</button>}
      </div>
    </div>
    {error&&<div role="alert" className="af01-error"><ShieldAlert size={17}/>{error}</div>}
    {!batch?<div className="af01-before" role="status">
      <div className="af01-before__symbol"><Microscope size={31}/></div>
      <strong>{phase==="FETCHING"?(ru?"Загружаются настоящие биржевые свечи…":"Retrieving genuine public exchange candles…"):(ru?"Научный запуск ещё не выполнен.":"The batch has not been run yet.")}</strong>
      <p>{phase==="FETCHING"?(ru?"Нет подставленных значений. Каждому активу нужен полный непрерывный источник.":"No placeholder values. Each asset requires continuous, validated source bars."):
        (ru?"Нажмите запуск: фабрика автоматически рассчитает два протокола по каждому активу, не совершая сделок.":"Run the frozen batch to evaluate two protocols per asset without placing orders.")}</p>
      <div className="af01-before__chips"><span>DISCOVERY 011 · TRAIN / OOS</span><span>RESEARCH 009 · COSTED WALK-FORWARD</span><span>QUARANTINED</span></div>
    </div>:<>
      <div className="af01-runmeta" role="status">
        <div><Activity size={16}/><b>{ok.length} / {FACTORY_ASSETS.length}</b> {ru?"полных исследований":"complete studies"}</div>
        <span><Clock3 size={14}/>{new Date(batch.finishedAt).toLocaleString(ru?"ru-RU":"en-US")}</span>
        <span>{batch.venue} · {batch.feeBps} bps / {ru?"сделку":"turn"}</span>
      </div>
      <div className="af01-asset-grid">
        {batch.runs.map(run=><button type="button" key={run.symbol} aria-pressed={selected===run.symbol} onClick={()=>setSelected(run.symbol)}
          className="af01-asset">
          <div className="af01-asset__head"><strong>{run.symbol}</strong><span className={run.status==="RESEARCH_ONLY"?"is-good":"is-bad"}>{run.status==="RESEARCH_ONLY"?"SOURCE OBSERVED":"SOURCE UNAVAILABLE"}</span></div>
          {isSuccess(run)?<>
            <strong className="af01-asset__number">{simple(run.discovery.candidateMAE,4)}</strong>
            <span>{ru?"MAE · модель на OOS":"OOS candidate MAE"}</span>
            <div className="af01-asset__metrics"><span>OOS {run.discovery.testSamples} bars</span><span>{ru?"Без научной валидации":"NOT VALIDATED"}</span></div>
          </>:<><XCircle size={27}/><p>{run.reason}</p></>}
        </button>)}
      </div>
      {ok.length>0&&<>
        <div className="af01-chart-grid">
          <article className="af01-chart">
            <div className="af01-chart__top"><div><span>PROTOCOL 011 / FORECAST ERROR</span><h3>{ru?"Модель против базового прогноза":"Candidate vs baseline"}</h3><p>{ru?"Меньше MAE = меньше ошибка прогноза волатильности, не доходность.":"Lower MAE = lower magnitude-forecast error, not investment returns."}</p></div><BarChart3 size={22}/></div>
            <div className="af01-chart__plot" role="img" aria-label="Observed forecast errors, original scale">
              <ResponsiveContainer width="100%" height="100%"><BarChart data={rows1} margin={{top:15,right:10,bottom:7,left:0}}>
                <CartesianGrid stroke="rgba(255,255,255,.09)" strokeDasharray="4 6" vertical={false}/>
                <XAxis dataKey="symbol" tick={{fill:"#bbc3cd",fontSize:11}} axisLine={false} tickLine={false}/>
                <YAxis tick={{fill:"#9aa6b2",fontSize:10}} domain={[0,"auto"]} axisLine={false} tickLine={false} width={42}/>
                <Tooltip formatter={(v,name)=>[simple(Number(v)),String(name)]} contentStyle={{background:"#111820",border:"1px solid #343943",borderRadius:12}}/>
                <Legend wrapperStyle={{fontSize:10}}/>
                <Bar dataKey="baseline" name="Baseline MAE" fill="#7b8795" radius={[5,5,0,0]}/>
                <Bar dataKey="challenger" name="Selected MAE" fill="#ff7864" radius={[5,5,0,0]}/>
              </BarChart></ResponsiveContainer>
            </div>
          </article>
          <article className="af01-chart">
            <div className="af01-chart__top"><div><span>PROTOCOL 009 / HISTORICAL MODEL</span><h3>{ru?"Walk-forward с комиссиями":"Costed walk-forward"}</h3><p>{ru?"Смоделированная OOS-доходность, не биржевые сделки и не обещание прибыли.":"Modelled OOS returns — no independent fills and no promise of profits."}</p></div><BarChart3 size={22}/></div>
            <div className="af01-chart__plot" role="img" aria-label="Historical costed OOS model comparison in percent">
              <ResponsiveContainer width="100%" height="100%"><BarChart data={rows2} margin={{top:15,right:10,bottom:7,left:0}}>
                <CartesianGrid stroke="rgba(255,255,255,.09)" strokeDasharray="4 6" vertical={false}/>
                <XAxis dataKey="symbol" tick={{fill:"#bbc3cd",fontSize:11}} axisLine={false} tickLine={false}/>
                <YAxis tick={{fill:"#9aa6b2",fontSize:10}} tickFormatter={value=>value+"%"} axisLine={false} tickLine={false} width={48}/>
                <Tooltip formatter={(v,name)=>[percentage(Number(v)),String(name)]} contentStyle={{background:"#111820",border:"1px solid #343943",borderRadius:12}}/>
                <ReferenceLine y={0} stroke="rgba(255,255,255,.5)"/>
                <Legend wrapperStyle={{fontSize:10}}/>
                <Bar dataKey="costed" name="SMA net" fill="#ff7864" radius={[4,4,0,0]}/>
                <Bar dataKey="passive" name="Passive net" fill="#b6bbc6" radius={[4,4,0,0]}/>
                <Bar dataKey="stress" name="Double fee" fill="#c39573" radius={[4,4,0,0]}/>
              </BarChart></ResponsiveContainer>
            </div>
          </article>
        </div>
        {active&&<div className="af01-detail">
          <div className="af01-detail__head"><div><span>EXPERIMENT DOSSIER · {active.symbol}</span><h3>{ru?"Честный результат и условия.":"Evidence, without embellishment."}</h3></div><span className="af01-detail__badge">RESEARCH · QUARANTINED</span></div>
          <div className="af01-metric-grid">
            <Metric label="TRAIN / TEST" value={active.discovery.trainSamples+" / "+active.discovery.testSamples} caption={ru?"Число наблюдений Discovery 011":"Discovery 011 source observations"}/>
            <Metric label={ru?"ВЫБРАНО НА TRAIN":"TRAIN-SELECTED MODEL"} value={active.discovery.selectedCandidate.replace("EWMA_","E-").replace("SMA30_","S30-")} caption="Not selected on holdout"/>
            <Metric label={ru?"OOS: РАЗНИЦА MAE":"OOS MAE DIFFERENCE"} value={simple(active.discovery.improvementMAE,5)} caption={ru?"Положительное = меньше ошибка":"Positive = smaller error"}/>
            <Metric label={ru?"КОМИССИИ":"ASSUMED FEE"} value={FACTORY_FEES_BPS+" bps"} caption={ru?"Гипотетические издержки":"Historical cost assumption"}/>
            <Metric label={ru?"МОДЕЛЬ OOS":"MODELLED OOS"} value={percentage(active.walkforward.linkedOosReturnPct)} caption={ru?"Гипотетическая накопленная доходность":"Hypothetical linked outcome"}/>
            <Metric label={ru?"PASSIVE OOS":"PASSIVE OOS"} value={percentage(active.walkforward.linkedBenchmarkReturnPct)} caption={ru?"Гипотетический benchmark":"Hypothetical passive benchmark"}/>
          </div>
          <div className="af01-detail__footer"><ShieldAlert size={17}/>{ru
            ?"Оба исследования остаются NOT STATISTICALLY VALIDATED. Множественные попытки, независимая проверка, реальные комиссии/исполнение и независимый holdout не подтверждены. Передача результатов в Paper Trading не активирована."
            :"Both protocols remain NOT STATISTICALLY VALIDATED. Researcher selection effects, independent review, actual execution/costs and independent holdout are not established. Paper Trading handoff is not enabled."}</div>
        </div>}
      </>}
      {failed.length>0&&<div className="af01-error"><XCircle size={18}/>{ru?"Не все рынки отдали полный набор свечей. Ошибки не скрываются.":"Some venues did not return complete candle histories; failures are displayed and never silently filled."}</div>}
    </>}
    <div className="af01-bottom">
      <div><ShieldCheck size={19}/><span>{ru?"Права исполнения закрыты. Стратегии не получают реальные счета или разрешение на торговлю.":"Execution authority remains closed. Research does not access real accounts or authorize trading."}</span></div>
      <div className="af01-bottom__links"><Link to="/academy/discovery">{ru?"Протокол Discovery":"Discovery protocol"}<ArrowUpRight size={15}/></Link><Link to="/forward-paper">Forward Paper <ArrowUpRight size={15}/></Link><Link to="/research-health">{ru?"Целостность журнала":"Evidence health"}<ArrowUpRight size={15}/></Link></div>
    </div>
  </section>;
}
