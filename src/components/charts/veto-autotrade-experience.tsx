import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BarChart3,
  Bot, BrainCircuit, Check, ChevronDown, CircleHelp, Clock3, Eye,
  Gauge, History, Layers3, LockKeyhole, Pause, Play, RefreshCw,
  ShieldCheck, SlidersHorizontal, Sparkles, TrendingUp, Zap,
} from "lucide-react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import { useI18n } from "@/lib/i18n";
import {
  AUTOTRADE_MODES, autotradeDrawdown, buildRetrospectiveTrades,
  illustrativeAutotradeCandles, validAutotradeBalance,
  type AutotradeFill, type AutotradeRisk, type AutotradeHypothesis,
} from "@/domain/veto-autotrade-private";
import "./veto-autotrade.css";

type DataStatus = "loading" | "observed" | "illustrative";
const markets = ["BTC", "ETH", "SOL"] as const;
const risks: readonly AutotradeRisk[] = ["conservative","balanced","aggressive"];
const hypotheses: readonly AutotradeHypothesis[] = ["H01","H02","H03","H04"];
const money=(x:number, decimals=2)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:decimals,maximumFractionDigits:decimals}).format(x);
const time=(value:number, ru:boolean)=>new Date(value).toLocaleString(ru?"ru-RU":"en-US",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"UTC"});
const signed=(n:number,decimals=2)=>(n>0?"+":"")+n.toFixed(decimals)+"%";
const hypLabel:Record<AutotradeHypothesis,{ru:string;en:string;ruSub:string;enSub:string}>={
  H01:{ru:"Импульс цены",en:"Velocity",ruSub:"Следование направлению закрытой свечи",enSub:"Completed-candle direction"},
  H02:{ru:"Возврат к среднему",en:"Mean Reversion",ruSub:"Отбор исторических отклонений",enSub:"Retrospective deviation filter"},
  H03:{ru:"Пробой структуры",en:"Structure Break",ruSub:"Отбор движения выше прошлого закрытия",enSub:"Move above previous close"},
  H04:{ru:"Объём и тренд",en:"Volume Pulse",ruSub:"Исторические свечи с объёмом",enSub:"Historical bars with volume"},
};
const riskCopy:Record<AutotradeRisk,{ru:string;en:string;detailRu:string;detailEn:string}>={
  conservative:{ru:"Осторожный",en:"Conservative",detailRu:"Меньше операций · 12% экспозиции",detailEn:"Fewer samples · 12% notional"},
  balanced:{ru:"Сбалансированный",en:"Balanced",detailRu:"Средняя частота · 25% экспозиции",detailEn:"Medium cadence · 25% notional"},
  aggressive:{ru:"Агрессивный",en:"Aggressive",detailRu:"Чаще сделки · 42% экспозиции",detailEn:"Frequent samples · 42% notional"},
};

function ScenarioCandles({
  bars, trades, selected, onSelect, ru,
}: {
  bars: readonly Candle[]; trades: readonly AutotradeFill[];
  selected: string | null; onSelect: (id:string)=>void; ru:boolean;
}) {
  if(!bars.length) return <div className="at-chart-empty">{ru?"История загружается":"Loading history"}</div>;
  const recent=bars.slice(-68);
  const rangeLow=Math.min(...recent.map(b=>b.low));
  const rangeHigh=Math.max(...recent.map(b=>b.high));
  const spread=Math.max(1,rangeHigh-rangeLow);
  const hi=rangeHigh+spread*.12;
  const lo=rangeLow-spread*.12;
  const w=1120,h=390,left=28,right=90,top=25,bottom=38;
  const x=(i:number)=>left+i*(w-left-right)/Math.max(1,recent.length-1);
  const y=(p:number)=>top+(hi-p)/(hi-lo)*(h-top-bottom);
  const maxT=recent[recent.length-1]!.openTime;
  const minT=recent[0]!.openTime;
  const marks=trades.filter(t=>t.enteredAt>=minT&&t.enteredAt<=maxT);
  const qty=recent.length;
  return <svg className="at-candles" viewBox="0 0 1120 390" role="img"
    aria-label={ru?"Исторический свечной график с метками гипотетических сделок":"Historical candlestick chart with hypothetical trade markers"}
    preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient id="atChartWash" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%" stopColor="#39dfba" stopOpacity=".095"/>
        <stop offset="100%" stopColor="#39dfba" stopOpacity="0"/>
      </linearGradient>
      <filter id="atMarkerGlow"><feGaussianBlur stdDeviation="3"/></filter>
    </defs>
    <rect width="1120" height="390" fill="transparent"/>
    {[0,.25,.5,.75,1].map((v,i)=>{
      const value=hi-v*(hi-lo), yy=y(value);
      return <g key={i}><line x1={left} y1={yy} x2={w-right+9} y2={yy} stroke="#25333c" strokeDasharray="3 6" opacity=".72"/>
        <text x={w-76} y={yy+4} fill="#82939d" fontSize="11" fontFamily="monospace">{value.toLocaleString("en-US",{maximumFractionDigits:0})}</text></g>;
    })}
    {[0,.2,.4,.6,.8,1].map((v,i)=>{
      const index=Math.floor(v*(qty-1)), c=recent[index]!;
      return <g key={i}><line x1={x(index)} y1={top} x2={x(index)} y2={h-bottom+5} stroke="#26313b" opacity=".4"/>
        <text x={x(index)} y={h-13} fill="#71848c" fontSize="11" textAnchor="middle" fontFamily="monospace">
          {new Date(c.openTime).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"UTC"})}
        </text></g>;
    })}
    <path d={`M ${x(0)} ${y(recent[0]!.close)} ${recent.map((b,i)=>`L ${x(i)} ${y(b.close)}`).join(" ")} L ${x(qty-1)} ${h-bottom} L ${x(0)} ${h-bottom} Z`}
      fill="url(#atChartWash)" opacity=".8"/>
    {recent.map((c,i)=>{
      const rising=c.close>=c.open,color=rising?"#45d4b1":"#f08392";
      const center=x(i),width=Math.max(3,Math.min(11,(w-left-right)/qty*.63));
      return <g key={c.openTime}>
        <line x1={center} x2={center} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth="1.3" opacity=".92"/>
        <rect x={center-width/2} y={Math.min(y(c.open),y(c.close))}
          width={width} height={Math.max(1.8,Math.abs(y(c.open)-y(c.close)))}
          rx="1.4" fill={color} opacity={rising?".92":".84"}/>
      </g>;
    })}
    {marks.map(t=>{
      const pos=recent.findIndex(c=>c.openTime===t.enteredAt);
      if(pos<0)return null;
      const cx=x(pos), cy=t.direction==="LONG"?y(recent[pos]!.low)+25:y(recent[pos]!.high)-26;
      const positive=t.pnl>=0,color=positive?"#65eccd":"#ff9b9c";
      const isSelected=t.id===selected;
      return <g key={t.id} role="button" tabIndex={0}
        aria-label={`Historical ${t.direction}, ${money(t.pnl)}`}
        onClick={()=>onSelect(t.id)}
        onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onSelect(t.id);}}}
        style={{cursor:"pointer"}}>
        {isSelected&&<circle cx={cx} cy={cy} r="24" fill={color} opacity=".12" filter="url(#atMarkerGlow)"/>}
        <circle cx={cx} cy={cy} r={isSelected?13:10} fill="#121e26" stroke={color} strokeWidth={isSelected?2.5:1.5}/>
        <path d={t.direction==="LONG"?
          `M${cx} ${cy-5}l-4 6h8z`:`M${cx} ${cy+5}l-4 -6h8z`}
          fill={color}/>
      </g>;
    })}
    <line x1={left} x2={w-right+9} y1={y(recent.at(-1)!.close)} y2={y(recent.at(-1)!.close)}
      stroke="#d8e4eb" strokeWidth="1" strokeDasharray="5 5" opacity=".5"/>
    <rect x={w-82} y={y(recent.at(-1)!.close)-12} width="78" height="24" rx="6" fill="#e2ebe9"/>
    <text x={w-43} y={y(recent.at(-1)!.close)+4} fill="#192328" textAnchor="middle"
      fontFamily="monospace" fontSize="11" fontWeight="700">
      {recent.at(-1)!.close.toFixed(recent.at(-1)!.close>100?0:2)}
    </text>
  </svg>;
}

function EquityCurve({trades,initial,ru}:{trades:readonly AutotradeFill[];initial:number;ru:boolean}) {
  const points=[initial,...trades.map(t=>t.balanceAfter)];
  const low=Math.min(...points), high=Math.max(...points), range=Math.max((high-low)*1.55,1);
  const min=low-range*.2,max=high+range*.2;
  const x=(i:number)=>20+i*510/Math.max(1,points.length-1);
  const y=(p:number)=>130-(p-min)/(max-min)*105;
  const d=points.map((p,i)=>`${i===0?"M":"L"} ${x(i).toFixed(2)} ${y(p).toFixed(2)}`).join(" ");
  const area=d+` L ${x(points.length-1)} 145 L 20 145 Z`;
  return <svg className="at-equity-svg" viewBox="0 0 550 160" role="img"
    aria-label={ru?"Кривая гипотетического капитала":"Hypothetical equity curve"}>
    <defs><linearGradient id="atEquityFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#69e9cc" stopOpacity=".28"/>
      <stop offset="100%" stopColor="#69e9cc" stopOpacity="0"/>
    </linearGradient></defs>
    {[40,90,140].map(y=><line key={y} x1="15" x2="535" y1={y} y2={y} stroke="#303d43" strokeDasharray="4 6"/>)}
    <path d={area} fill="url(#atEquityFill)"/><path d={d} fill="none" stroke="#69e9cc" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx={x(points.length-1)} cy={y(points.at(-1)!)} r="4" fill="#9cffe3" stroke="#203b36" strokeWidth="3"/>
  </svg>;
}

export function VetoAutoTradeExperience() {
  const {locale,setLocale}=useI18n();
  const ru=locale==="ru";
  const [symbol,setSymbol]=useState<(typeof markets)[number]>("BTC");
  const [risk,setRisk]=useState<AutotradeRisk>("balanced");
  const [hypothesis,setHypothesis]=useState<AutotradeHypothesis>("H01");
  const [balanceText,setBalanceText]=useState("1000");
  const [bars,setBars]=useState<Candle[]>(()=>illustrativeAutotradeCandles("BTC"));
  const [feed,setFeed]=useState<DataStatus>("illustrative");
  const [loading,setLoading]=useState(false);
  const [run,setRun]=useState(false);
  const [cursor,setCursor]=useState(83);
  const [selectedTrade,setSelectedTrade]=useState<string|null>(null);
  const [tradeTab,setTradeTab]=useState<"activity"|"insights">("activity");
  const [speed,setSpeed]=useState(1);
  const [sessionStarted,setSessionStarted]=useState(false);
  const [error,setError]=useState("");
  const initial=validAutotradeBalance(balanceText);
  const load=useCallback(async(controller:AbortController)=>{
    // Always signal that fallback bars are illustrative, not source history.
    setBars(illustrativeAutotradeCandles(symbol));
    setFeed("illustrative");
    try {
      const data=await fetchCandles(symbol,"5m",160,controller.signal);
      if(controller.signal.aborted)return;
      const completed=data.filter(b=>b.closeTime<Date.now()-1000);
      if(completed.length<32)throw new Error("NOT_ENOUGH_CLOSED_BARS");
      setBars(completed);
      setFeed("observed");
      setCursor(Math.min(83,completed.length-1));
      setRun(false);
      setSessionStarted(false);
      setSelectedTrade(null);
    } catch {
      if(controller.signal.aborted)return;
      setBars(illustrativeAutotradeCandles(symbol));
      setCursor(83);
      setFeed("illustrative");
      setRun(false);
      setSelectedTrade(null);
    }
  },[symbol]);
  useEffect(()=>{const controller=new AbortController();void load(controller);return()=>controller.abort();},[load]);
  const allTrades=useMemo(()=>buildRetrospectiveTrades(bars,initial??1000,risk,hypothesis),[bars,initial,risk,hypothesis]);
  const visibleBars=useMemo(()=>bars.slice(0,Math.max(2,cursor+1)),[bars,cursor]);
  const visibleTrades=useMemo(()=>allTrades.filter(t=>t.exitedAt<=visibleBars.at(-1)!.closeTime),[allTrades,visibleBars]);
  const current=visibleTrades.at(-1)?.balanceAfter??(initial??1000);
  const pnl=current-(initial??1000);
  const winners=visibleTrades.filter(t=>t.pnl>0);
  const winRate=visibleTrades.length?100*winners.length/visibleTrades.length:0;
  const drawdown=autotradeDrawdown(visibleTrades,initial??1000);
  const selected=visibleTrades.find(t=>t.id===selectedTrade)??visibleTrades.at(-1)??null;
  const lastPrice=visibleBars.at(-1)?.close??null;
  useEffect(()=>{
    if(!run || cursor>=bars.length-1){if(cursor>=bars.length-1)setRun(false);return;}
    const timer=window.setInterval(()=>setCursor(v=>Math.min(v+1,bars.length-1)),speed===1?480:110);
    return()=>window.clearInterval(timer);
  },[run,cursor,bars.length,speed]);
  useEffect(()=>{setRun(false);setCursor(Math.min(83,bars.length-1));setSelectedTrade(null);setSessionStarted(false);},[risk,hypothesis,bars]);
  const start=()=>{
    if(initial===null){setError(ru?"Введите баланс от $1 до $1 трлн.":"Enter $1–$1 trillion.");return;}
    setError("");setSessionStarted(true);
    setCursor(prev=>prev>=bars.length-1?0:prev);
    setRun(true);
  };
  const doReset=()=>{setCursor(0);setRun(false);setSelectedTrade(null);setSessionStarted(true);};
  const heading=ru?"Лаборатория автономной торговли":"Autonomous trading studio";
  const statusLabel=feed==="loading"?(ru?"ЗАГРУЗКА ИСТОРИИ":"LOADING HISTORY"):feed==="observed"?
    (ru?"ИСТОРИЧЕСКИЕ СВЕЧИ · HYPERLIQUID":"HISTORICAL CANDLES · HYPERLIQUID"):
    (ru?"СИНТЕТИЧЕСКИЙ ПРИМЕР":"SYNTHETIC SAMPLE");
  return <div className="veto-autotrade">
    <div className="at-glow at-glow-a" aria-hidden="true"/><div className="at-glow at-glow-b" aria-hidden="true"/>
    <header className="at-header">
      <a className="at-brand" href="/veto-charts" aria-label={ru?"Назад в VETO Chart":"Back to VETO Chart"}>
        <img src="/veto-mark.svg" alt="" width="33" height="33"/><span><b>VETO</b><small>INTELLIGENCE / CHARTS</small></span>
      </a>
      <div className="at-header-center"><span className="at-mini-dot"/><span>VETO AUTO TRADE</span><span className="at-header-lab">PRIVATE STUDIO</span></div>
      <div className="at-header-actions">
        <button type="button" onClick={()=>setLocale(ru?"en":"ru")} aria-label="Switch language">{ru?"RU":"EN"}</button>
        <a href="/veto-charts" className="at-close"><ArrowLeft size={16}/><span>{ru?"К графику":"Back to chart"}</span></a>
      </div>
    </header>
    <main className="at-body">
      <div className="at-eyebrow"><Sparkles size={14}/><span>VETO / NEXT GENERATION TRADING EXPERIENCE</span></div>
      <div className="at-hero-row">
        <div><h1>{heading}<span className="at-title-spark">✦</span></h1>
          <p>{ru?"Управляй виртуальными стратегиями. Наблюдай за каждой сделкой. Понимай логику решений.":"Choose a virtual strategy. Watch each trade unfold. Understand every decision."}</p>
        </div>
        <div className="at-mode-switch" aria-label={ru?"Тип торговли":"Trading type"}>
          <div className="at-mode-active"><span className="at-mode-icon"><Bot size={18}/></span>
            <span><b>PAPER AUTO</b><small>{ru?"Доступен в демо":"Preview available"}</small></span><Check size={15}/></div>
          <div className="at-mode-disabled" aria-disabled="true">
            <LockKeyhole size={18}/><span><b>REAL TRADING</b><small>COMING SOON</small></span></div>
        </div>
      </div>
      <div className="at-disclosure" role="note"><ShieldCheck size={17}/><div>
        <b>{ru?"PRIVATE / ИСТОРИЧЕСКАЯ СИМУЛЯЦИЯ":"PRIVATE / HISTORICAL SIMULATION"}</b>
        <span>{ru?"В этой версии алгоритм выбирает направление после завершения свечи. Это не реальная доходность, прогноз или исполненный ордер; средства не используются."
          :"This version selects a direction after each candle closes. This is not real performance, predictive trading or an executed order. No funds are used."}</span>
      </div></div>
      <div className="at-main-grid">
        <aside className="at-sidebar">
          <div className="at-surface at-config-panel">
            <div className="at-panel-top"><span className="at-icon-box"><SlidersHorizontal size={17}/></span><div><h2>{ru?"Настрой свой бот":"Build your bot"}</h2><small>{ru?"Твоя виртуальная торговая сессия":"Your virtual strategy session"}</small></div></div>
            <label className="at-field"><span>{ru?"Рынок":"Market"}</span>
              <div className="at-market-list">{markets.map(m=><button key={m} type="button" className={symbol===m?"selected":""} aria-pressed={symbol===m} onClick={()=>setSymbol(m)}>
                <span className={`at-coin at-coin-${m.toLowerCase()}`}>{m==="BTC"?"₿":m==="ETH"?"◆":"◎"}</span>{m}</button>)}</div>
            </label>
            <label className="at-field"><span>{ru?"Виртуальный депозит":"Virtual starting balance"} <small>USD</small></span>
              <div className="at-input-wrap"><b>$</b><input type="number" min="1" max="1000000000000" step="any" inputMode="decimal" value={balanceText} onChange={event=>setBalanceText(event.target.value)} aria-invalid={initial===null}/></div>
            </label>
            <div className="at-field"><span>{ru?"Стиль торговли":"Trading personality"}</span>
              <div className="at-risk-options">{risks.map(r=><button type="button" key={r} onClick={()=>setRisk(r)} aria-pressed={risk===r} className={risk===r?"active":""}>
                <span className={`at-risk-symbol ${r}`}><Gauge size={16}/></span>
                <span><b>{ru?riskCopy[r].ru:riskCopy[r].en}</b><small>{ru?riskCopy[r].detailRu:riskCopy[r].detailEn}</small></span>
                <span className="at-radio-dot"/></button>)}</div>
            </div>
            <div className="at-field"><span>{ru?"Гипотеза VETO":"VETO hypothesis"} <small>{ru?"демо-фильтр":"demo filter"}</small></span>
              <div className="at-hypothesis-options">{hypotheses.map(id=><button key={id} type="button" aria-pressed={hypothesis===id} onClick={()=>setHypothesis(id)} className={hypothesis===id?"active":""}>
                <span>{id}</span><b>{ru?hypLabel[id].ru:hypLabel[id].en}</b><ChevronDown size={12}/></button>)}</div>
            </div>
            {error&&<p className="at-error" role="alert">{error}</p>}
            <div className="at-control-row">
              <button type="button" className="at-start" onClick={run?()=>setRun(false):start}>
                {run?<Pause size={18} fill="currentColor"/>:<Play size={18} fill="currentColor"/>}
                {run?(ru?"Пауза":"Pause"):(sessionStarted?(ru?"Продолжить":"Resume"):(ru?"Запустить Paper Bot":"Launch Paper Bot"))}
                <ArrowRight size={16}/></button>
              <button type="button" className="at-reset" onClick={doReset} aria-label={ru?"Сбросить воспроизведение":"Reset replay"} title={ru?"Заново":"Restart"}><RefreshCw size={18}/></button>
            </div>
            <div className="at-bot-status"><div className={`at-bot-avatar ${run?"running":""}`}><Bot size={20}/></div><span><b>VETO QUANT / {hypothesis}</b><small>{run?(ru?"Воспроизведение событий":"Replaying past market"):sessionStarted?(ru?"Ожидает продолжения":"Ready to resume"):(ru?"Готов к запуску":"Ready to launch")}</small></span><span className={`at-online-dot ${run?"on":""}`}/></div>
          </div>
          <div className="at-surface at-insight-mini"><div><BrainCircuit size={19}/><b>VETO INTELLIGENCE</b></div>
            <h3>{ru?"Почему эта стратегия?":"Why this strategy?"}</h3>
            <p>{ru?hypLabel[hypothesis].ruSub:hypLabel[hypothesis].enSub}. {ru?"В демо правила работают с уже закрытыми свечами, поэтому результат нельзя оценивать как прогноз.":"Demo rules use already-closed bars; this is not forward prediction."}</p>
            <span><Check size={12}/>{ru?"Только виртуальная модель":"Simulation only"}</span>
          </div>
        </aside>
        <div className="at-workspace">
          <div className="at-kpis">
            <div className="at-kpi at-kpi-primary"><div className="at-kpi-label"><span>{ru?"Виртуальный капитал":"Virtual equity"}</span><span className="at-kpi-pip"/></div>
              <strong>{money(current)}</strong><small>{ru?"Начало":"Started"} {initial===null?"—":money(initial)} <span>{pnl>=0?"↗":"↘"} {signed(initial?100*pnl/initial:0)}</span></small></div>
            <div className="at-kpi"><div className="at-kpi-label"><span>{ru?"Сценарный P&L":"Scenario P&L"}</span><TrendingUp size={15}/></div>
              <strong className={pnl>=0?"positive":"negative"}>{pnl>=0?"+":""}{money(pnl)}</strong><small>{ru?"С учётом условных расходов":"After modeled costs"}</small></div>
            <div className="at-kpi"><div className="at-kpi-label"><span>WIN RATE</span><Activity size={15}/></div>
              <strong>{visibleTrades.length?winRate.toFixed(1)+"%":"—"}</strong><small>{winners.length}/{visibleTrades.length} {ru?"положительных примеров":"positive scenarios"}</small></div>
            <div className="at-kpi"><div className="at-kpi-label"><span>MAX DRAWDOWN</span><Gauge size={15}/></div>
              <strong>{drawdown.toFixed(2)}%</strong><small>{ru?"По искусственной кривой":"Illustrative equity only"}</small></div>
          </div>
          <section className="at-surface at-chart-card">
            <div className="at-chart-head"><div className="at-chart-meta"><div className="at-chart-market"><span className={`at-coin at-coin-${symbol.toLowerCase()}`}>{symbol==="BTC"?"₿":symbol==="ETH"?"◆":"◎"}</span><div><h2>{symbol} <span>/ USD</span></h2><small>HYPERLIQUID · 5M · AFTER TRADE</small></div></div>
              <strong>{lastPrice==null?"—":money(lastPrice)}</strong></div>
              <div className="at-chart-badges"><span className={`at-feed-badge ${feed}`}><span/>{statusLabel}</span><button type="button" onClick={()=>setSpeed(v=>v===1?4:1)} className="at-speed" aria-label={ru?"Скорость воспроизведения":"Playback speed"}>{speed===1?"1×":"4×"}</button></div>
            </div>
            <div className="at-chart-subline"><span><span className="at-live-pip"/> {run?(ru?"СЦЕНАРИЙ ВОСПРОИЗВОДИТСЯ":"SCENARIO REPLAYING"):(ru?"ИСТОРИЧЕСКИЙ РЕЖИМ":"HISTORICAL MODE")}</span><span>{ru?"Свечи":"Candles"} {visibleBars.length} / {bars.length}</span></div>
            <ScenarioCandles bars={visibleBars} trades={visibleTrades} selected={selected?.id??null} onSelect={setSelectedTrade} ru={ru}/>
            <div className="at-chart-foot"><div className="at-legend"><span><i className="buy"/> LONG</span><span><i className="sell"/> SHORT</span><span><i className="entry"/> {ru?"Условная сделка":"Hypothetical entry"}</span></div>
              <span><Clock3 size={13}/> {ru?"Исторический OHLC · не исполнение":"Historical OHLC · not execution"}</span></div>
          </section>
          <div className="at-under-chart">
            <section className="at-surface at-equity-card">
              <div className="at-section-title"><div><span className="at-section-pretitle">PERFORMANCE / 01</span><h3>{ru?"Кривая капитала":"Equity journey"}</h3></div><BarChart3 size={18}/></div>
              <div className="at-equity-highlight"><strong className={pnl>=0?"positive":"negative"}>{pnl>=0?"+":""}{money(pnl)}</strong><small>{ru?"Гипотетический итог":"Hypothetical outcome"}</small></div>
              <EquityCurve trades={visibleTrades} initial={initial??1000} ru={ru}/>
              <div className="at-equity-stats"><span>{ru?"Операций":"Trades"} <b>{visibleTrades.length}</b></span><span>{ru?"Средний P&L":"Avg. P&L"} <b>{visibleTrades.length?money(pnl/visibleTrades.length):"—"}</b></span></div>
            </section>
            <section className="at-surface at-decision-card">
              <div className="at-section-title"><div><span className="at-section-pretitle">VETO EXPLAIN / 02</span><h3>{ru?"Почему бот так поступил?":"Why did the bot do this?"}</h3></div><BrainCircuit size={19}/></div>
              {selected?<><div className="at-decision-highlight"><span className={selected.pnl>=0?"at-up":"at-down"}>{selected.direction==="LONG"?<ArrowUpRight size={16}/>:<ArrowDownRight size={16}/>} {selected.direction}</span>
                <strong>{selected.pnl>=0?"+":""}{money(selected.pnl)}</strong></div>
                <p>{selected.reasonCode==="SCENARIO_COUNTEREXAMPLE"?
                  (ru?"Контрпример: модель намеренно выбрала противоположную сторону, чтобы показать возможный убыток и расходы.": "Counterexample: the model intentionally selected the opposite side to illustrate loss and costs."):
                  (ru?"После закрытия свечи сценарий увидел итоговое направление и выбрал соответствующий вход задним числом. Это не было предсказанием VETO.":"After the bar closed, this scenario knew the direction and selected a retrospective entry. VETO did not predict this move.")}</p>
                <div className="at-reason-tags"><span>{hypothesis}</span><span>{ru?riskCopy[risk].ru:riskCopy[risk].en}</span><span>EX-POST</span></div>
                <div className="at-evidence-grid"><span>{ru?"Время свечи":"Candle timestamp"}<b>{time(selected.enteredAt,ru)}</b></span><span>{ru?"Результат создан":"Result generated"}<b>{time(selected.generatedAt,ru)}</b></span><span>{ru?"Вход · выход":"Entry · exit"}<b>{money(selected.entry)} → {money(selected.exit)}</b></span><span>{ru?"Расходы":"Costs"}<b>{money(selected.fee+selected.slippage)}</b></span></div>
              </>:<div className="at-no-decision"><CircleHelp size={22}/><p>{ru?"Запусти сценарий, чтобы увидеть объяснение каждой гипотетической сделки.":"Start the scenario to inspect each hypothetical trade."}</p></div>}
            </section>
          </div>
          <section className="at-surface at-history">
            <div className="at-section-title"><div><span className="at-section-pretitle">ACTIVITY / 03</span><h3>{ru?"Журнал автономных операций":"Autonomous activity journal"}</h3></div>
              <div className="at-history-nav"><button type="button" className={tradeTab==="activity"?"active":""} onClick={()=>setTradeTab("activity")}><History size={14}/>{ru?"Сделки":"Trades"}</button>
                <button type="button" className={tradeTab==="insights"?"active":""} onClick={()=>setTradeTab("insights")}><Eye size={14}/>{ru?"Логи":"Bot logs"}</button></div></div>
            <div className="at-history-desktop">
              <div className="at-history-row head"><span>{ru?"Время свечи (UTC)":"Candle (UTC)"}</span><span>{ru?"Операция":"Action"}</span><span>{ru?"Вход":"Entry"}</span><span>{ru?"Выход":"Exit"}</span><span>{ru?"Результат":"Outcome"}</span><span>{ru?"Подробности":"Details"}</span></div>
              {[...visibleTrades].reverse().slice(0,16).map(t=><button type="button" className={`at-history-row ${selected?.id===t.id?"chosen":""}`} key={t.id} onClick={()=>setSelectedTrade(t.id)}>
                <span className="at-mono">{time(t.enteredAt,ru)}</span><span className={t.direction==="LONG"?"at-long":"at-short"}>{tradeTab==="activity"?t.direction:(t.reasonCode==="SCENARIO_COUNTEREXAMPLE"?"COUNTEREXAMPLE":"AFTER-CLOSE")}</span>
                <span className="at-mono">{money(t.entry)}</span><span className="at-mono">{money(t.exit)}</span>
                <span className={t.pnl>=0?"positive":"negative"}>{t.pnl>=0?"+":""}{money(t.pnl)}</span><span className="at-details-cell">{tradeTab==="activity"?hypothesis:(ru?"После свечи":"Ex-post")} <ArrowRight size={14}/></span>
              </button>)}
            </div>
            {!visibleTrades.length&&<div className="at-history-empty"><Activity size={22}/><p>{ru?"Журнал пуст. Нажми Start, чтобы запустить историческое воспроизведение.":"No events yet. Press Start to replay the historical scenario."}</p></div>}
            <div className="at-history-footer"><LockKeyhole size={13}/>{ru?"Только приватное демо. Здесь нет реальных ордеров и проверенной доходности.":"Private preview only. No exchange orders or verified performance."}</div>
          </section>
        </div>
      </div>
      <footer className="at-footer"><span>VETO <b>✦</b> MARGARYAN LABS</span><span>V74 / PRIVATE AFTER-TRADE STUDIO</span><span>{ru?"Демо без реальных средств":"Simulation · no real capital"}</span></footer>
    </main>
  </div>;
}
