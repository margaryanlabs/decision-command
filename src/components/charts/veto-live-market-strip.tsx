import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Activity, ArrowLeftRight, Bell, BellOff, ChevronDown, ChevronUp, MessageCircle, Radio, Waves } from "lucide-react";
import {
  connectVetoLiveMarket, emptyVetoLiveMarket,
  type VetoLiveMarketState,
} from "@/data/market/veto-live-market-stream";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { liveMarketStampCurrent, type VetoLiveEvent } from "@/domain/veto-live-market";
import type { VetoNowSnapshot } from "@/domain/veto-charts-now";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import type { Candle } from "@/data/market/market-intelligence";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import { VetoDecisionEvidenceChain } from "./veto-decision-evidence-chain";
import { VetoDecisionResearchPanel } from "./veto-charts-v72-decision-passport";
import { derivePairedLivePulse, type PairedLivePulse, type VetoLivePulse } from "@/domain/veto-live-pulse";
import { deriveObservedSessionCvd } from "@/domain/veto-observed-cvd";
import { deriveVetoLiquidity, deriveLiquidityDynamics, selectLiquidityDynamicsBooks, deriveLiquidityAnomalies, liquidityChangeCoverage, type LiquidityDepthChange, type LiquidityAnomaly } from "@/domain/veto-charts-v71-liquidity";
import {sentinelPreviewEnabled,currentLiquidityReference} from "@/domain/veto-sentinel-preview.mjs";
import "./veto-charts-v71-liquidity.css";
import "./veto-observed-cvd.css";
import "./veto-live-market-strip.css";
const VetoDerivativesPanel = lazy(() => import("./veto-derivatives-panel").then(m => ({ default: m.VetoDerivativesPanel })));
const VetoChartFlowDetail = lazy(() => import("./veto-chart-flow-detail").then(m => ({ default: m.VetoChartFlowDetail })));
const VetoLevelBenchmarkPanel = lazy(() => import("./veto-level-benchmark-panel").then(m => ({ default: m.VetoLevelBenchmarkPanel })));

const number = (n: number, digits=2) =>
  Number.isFinite(n) ? new Intl.NumberFormat("en-US",{maximumFractionDigits:digits}).format(n) : "—";
const amount = (n:number,quote:string) =>
  number(n>=1_000_000?n/1_000_000:n>=1_000?n/1_000:n,1) +
  (n>=1_000_000?"m":n>=1_000?"k":"") + " " + quote;
const pairingLabel=(state:PairedLivePulse["state"],ru:boolean):string=>({
  PAIRED:ru?"Сделки до снимка L2 · выборка до 15 с":"Executions before L2 snapshot · up to 15s sample",
  NO_CURRENT_BOOK:ru?"Нет актуального стакана":"Current L2 unavailable",
  NO_CURRENT_TRADES:ru?"Нет свежего потока сделок":"Current trades unavailable",
  UNPAIRED:ru?"Нет синхронной пары сделок и L2":"Trades and L2 not time-paired",
  INSUFFICIENT_SAMPLE:ru?"Недостаточная выборка сделок":"Insufficient execution sample",
})[state];
const pulseLabel=(kind:VetoLivePulse["kind"],ru:boolean):string=>({
  UNAVAILABLE:ru?"Ожидаю подтверждённый поток и стакан":"Awaiting verified trades and book",
  BUY_ALIGNED:ru?"Покупки и bid-ликвидность совпадают":"Buys and bid depth align",
  SELL_ALIGNED:ru?"Продажи и ask-ликвидность совпадают":"Sells and ask depth align",
  DIVERGENT:ru?"Сделки и заявки расходятся":"Executions and resting orders diverge",
  MIXED:ru?"Нет однозначного согласия источников":"No clear agreement between sources",
} as const)[kind];
const eventLabel = (e:VetoLiveEvent,ru:boolean,quote:string) =>
  e.kind==="LARGE_PRINT"
    ? (ru ? "Крупная исполненная " : "Large executed ") +
      (e.side==="B"?(ru?"покупка":"buy"):(ru?"продажа":"sell")) +
      " · "+amount(e.quoteNotional,quote)
    : (ru?"Перекос заявок в стакане":"One-sided resting book depth")+
      " · "+(e.side==="B"?(ru?"больше bid":"bid-heavy"):(ru?"больше ask":"ask-heavy"));

function playChime(ctx: AudioContext) {
  if (ctx.state !== "running" || document.visibilityState === "hidden") return;
  try {
    const osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type="sine";osc.frequency.value=660;
    gain.gain.setValueAtTime(.0001,ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.025,ctx.currentTime+.025);
    gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.18);
    osc.connect(gain);gain.connect(ctx.destination);
    osc.start();osc.stop(ctx.currentTime+.2);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }catch{/* Audio is optional and never blocks evidence. */}
}

/**
 * An isolated, compact market surface below the actual chart.
 * It does NOT modify OHLCV, Replay, VETO NOW, Decision or Watch.
 */
export function VetoLiveMarketStrip({symbol,quote,market,chart,candles,interval,enabled,ru,onAsk}:{
  symbol:string;quote:string;market:VetoMarket|null;chart:VetoNowSnapshot|null;
  candles:readonly Candle[];interval:AutoChartInterval;
  enabled:boolean;ru:boolean;onAsk:()=>void;
}) {
  const [state,setState]=useState<VetoLiveMarketState>(()=>emptyVetoLiveMarket(quote));
  const [expanded,setExpanded]=useState(false);
  const [paused,setPaused]=useState(false);
  // A stale websocket must cease to look live even if it stops dispatching events.
  const [,setSourceClock]=useState(()=>Date.now());
  useEffect(()=>{
    const tick=()=>setSourceClock(Date.now());
    const timer=window.setInterval(()=>{
      if(document.visibilityState==="visible")tick();
    },5_000);
    document.addEventListener("visibilitychange",tick);
    window.addEventListener("offline",tick);
    window.addEventListener("online",tick);
    return()=>{window.clearInterval(timer);
      document.removeEventListener("visibilitychange",tick);
      window.removeEventListener("offline",tick);
      window.removeEventListener("online",tick);};
  },[]);
  const [view,setView]=useState<"flow"|"trades"|"book"|"decision"|"derivatives"|"research"|"volume">("flow");
  const [sound,setSound]=useState(false);
  const played=useRef<string|null>(null);
  const audioRef=useRef<AudioContext|null>(null);
  useEffect(()=>()=>{if(audioRef.current)void audioRef.current.close();},[]);
  useEffect(()=>{
    setState(emptyVetoLiveMarket(quote));
    if(!enabled||paused)return;
    let active=true;
    const disconnect=connectVetoLiveMarket(symbol,quote,next=>{if(active)setState(next)});
    return ()=>{active=false;disconnect()};
  },[symbol,quote,enabled,paused]);
  // Recheck source timestamps at render time; transport flags alone can lag.
  const now=Date.now();
  const current=enabled && !paused && state.quote===quote && state.status!=="PAUSED" &&
    (typeof document==="undefined"||document.visibilityState==="visible") &&
    (typeof navigator==="undefined"||navigator.onLine);
  const connected=current&&state.status!=="CONNECTING";
  const tradesCurrent=connected&&state.tradesCurrent&&liveMarketStampCurrent(state.tradesAt,now)&&
    state.trades[0]?.symbol===symbol&&state.trades[0]?.time===state.tradesAt;
  const bookCurrent=connected&&state.bookCurrent&&liveMarketStampCurrent(state.bookAt,now)&&
    state.book?.symbol===symbol&&state.book.observedAt===state.bookAt;
  const live=tradesCurrent&&bookCurrent;
  const freshness=(verified:boolean,stamp:number|null)=>verified&&stamp!==null?(ru?"Актуально":"Current")+" · "+Math.max(0,Math.floor((now-stamp)/1000))+(ru?" с":"s"):
    !enabled?(ru?"Отключено":"Disabled"):!current?(ru?"Пауза":"Paused"):state.status==="CONNECTING"?(ru?"Подключение":"Connecting"):
    stamp===null?(ru?"Нет данных":"No sample"):(ru?"Неактуально":"Not current");
  const feedState=!enabled?"DISABLED":!current?"PAUSED":live?"LIVE":state.status==="LIVE"?"STALE":state.status;
  const lastTrade=tradesCurrent?state.trades[0]:null;
  const currentTrade=lastTrade?.symbol===symbol&&liveMarketStampCurrent(lastTrade.time,now)?lastTrade:null;
  const seenEvent=state.latestEvent&&state.latestEvent.symbol===symbol&&
    (state.latestEvent.source==="HYPERLIQUID_TRADES"?tradesCurrent:bookCurrent)&&
    now-state.latestEvent.observedAt>=0&&now-state.latestEvent.observedAt<8_000?state.latestEvent:null;
  useEffect(()=>{
    if(!seenEvent||!sound||played.current===seenEvent.id)return;
    played.current=seenEvent.id;
    if(audioRef.current)playChime(audioRef.current);
  },[sound,seenEvent]);
  const total=tradesCurrent?state.buyQuote+state.sellQuote:0;
  const buyShare=total>0?state.buyQuote/total:0;
  const volume=state.volumeObservation;
  const volumeReady=tradesCurrent&&volume.state==="OBSERVED"&&volume.to!==null&&now-volume.to<=11_000&&now>=volume.to;
  const volumeLabel=!tradesCurrent||volume.reason==="NO_CURRENT_TRADES"?(ru?"Нет актуальных исполнений":"Current executions unavailable"):
    volume.reason==="WARMUP"?(ru?"Накопление сопоставимых интервалов":"Collecting comparable windows"):
    volume.reason==="UNSUPPORTED_QUOTE"?(ru?"Валюта котировки не поддерживается":"Quote currency unsupported"):
    (ru?"Недостаточная или неактуальная выборка":"Insufficient or stale sample");
  const currentBook=bookCurrent?state.book:null;
  const bidDepth=currentBook?.bids.slice(0,5).reduce((n,l)=>n+l.quoteNotional,0) ?? 0;
  const askDepth=currentBook?.asks.slice(0,5).reduce((n,l)=>n+l.quoteNotional,0) ?? 0;
  const ratio=currentBook && bidDepth+askDepth>0 ? bidDepth/(bidDepth+askDepth) : null;
  const sessionCvd=deriveObservedSessionCvd({
    startedAt:state.session.startedAt,latestTradeAt:state.tradesAt,
    buyQuote:state.session.buyQuote,sellQuote:state.session.sellQuote,
    tradeCount:state.session.tradeCount,now,
    feedCurrent:tradesCurrent,connected,
  });
  const liquidity=deriveVetoLiquidity({
    symbol,quote,books:state.bookHistory,now,
    bookCurrent,connected,
  });
  const sentinelCurrent=sentinelPreviewEnabled(import.meta.env)?currentLiquidityReference({symbol,quote,market,enabled,bookCurrent,liquidity,now}):null;
  const dynamicsBooks=selectLiquidityDynamicsBooks({symbol,now,bookCurrent,latest:currentBook,retained:state.depthFrames});
  const dynamicsInput={symbol,quote,books:dynamicsBooks,now,bookCurrent,connected};
  const dynamics=deriveLiquidityDynamics(dynamicsInput);
  const anomalies=deriveLiquidityAnomalies(dynamicsInput);
  const anomalyCoverage=liquidityChangeCoverage(dynamicsInput);
  const anomalyLabel=(kind:LiquidityAnomaly["kind"])=>({
    BID_DEPTH_EXPANSION:ru?"Рост глубины BID":"BID depth expansion",
    BID_DEPTH_CONTRACTION:ru?"Снижение глубины BID":"BID depth contraction",
    BID_DEPTH_REVERSAL:ru?"Разворот глубины BID":"BID depth reversal",
    ASK_DEPTH_EXPANSION:ru?"Рост глубины ASK":"ASK depth expansion",
    ASK_DEPTH_CONTRACTION:ru?"Снижение глубины ASK":"ASK depth contraction",
    ASK_DEPTH_REVERSAL:ru?"Разворот глубины ASK":"ASK depth reversal",
    SPREAD_WIDENING:ru?"Расширение спреда":"Spread widening",
  })[kind];
  const depthLabel=(state:LiquidityDepthChange["state"])=>({
    EXPANDED:ru?"Рост объёма":"Depth expansion",CONTRACTED:ru?"Снижение объёма":"Depth contraction",
    MIXED:ru?"Разнонаправленное изменение":"Mixed change",STABLE:ru?"Без значимого изменения":"No material change",
  })[state];
  const pairing=derivePairedLivePulse({symbol,now,tradesCurrent,bookCurrent,
    prints:state.flowPrints,book:currentBook});
  const pulse=pairing.pulse;
  return <section className="v54-live" data-v54-live-market
    data-v54-feed-state={feedState}>
    <div className="v54-topline">
      <span className={"v54-mark"+(seenEvent?" is-event":"")} aria-hidden="true">
        <img src="/veto-mark.svg" width={20} height={20} alt=""/>
      </span>
      <div className="v54-summary">
        <strong>VETO <em>LIVE</em></strong>
        <small aria-live="polite" aria-atomic="true">
          {!enabled ? (ru?"Replay / рынок не подтверждён · поток отключён":"Replay / unverified market · feed disabled")
            : seenEvent ? eventLabel(seenEvent,ru,quote)
            : !current ? (ru?"Поток приостановлен":"Feed paused")
            : live ? (ru?"Наблюдаю сделки и стакан · Hyperliquid":"Observing trades and book · Hyperliquid")
            : state.status==="LIVE" ? (ru?"Поток подключён, но нет свежей пары сделок/L2":"Transport connected, fresh trades/L2 unavailable")
            : state.status==="DEGRADED" ? (ru?"Часть источников ещё не подтверждена":"Some sources not yet current")
            : (ru?"Подключение к бирже…":"Connecting to exchange…")}
        </small>
      </div>
      <span className={"v54-indicator"+(live?" is-live":"")} title={ru?"Статус подтверждения потока":"Live feed verification status"}>
        <Radio size={12} aria-hidden="true"/>{ru?({LIVE:"LIVE",STALE:"ЗАДЕРЖКА",CONNECTING:"ПОДКЛЮЧЕНИЕ",DEGRADED:"ЧАСТИЧНО",PAUSED:"ПАУЗА",DISABLED:"ВЫКЛ."} as const)[feedState]:feedState==="DISABLED"?"OFF":feedState}
      </span>
      <button type="button" className="v54-expand" aria-expanded={expanded}
        onClick={()=>setExpanded(v=>!v)}
        aria-label={expanded?(ru?"Свернуть поток рынка":"Collapse market flow"):(ru?"Открыть поток рынка":"Expand market flow")}>
        {expanded?<ChevronUp size={17}/>:<ChevronDown size={17}/>}
      </button>
    </div>
    {enabled&&<div className="vt-stream-controls">
      <button type="button" aria-pressed={paused} onClick={()=>setPaused(old=>!old)}>{paused?(ru?"Возобновить поток":"Resume stream"):(ru?"Приостановить поток":"Pause stream")}</button>
      <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(old=>!old)}>{expanded?(ru?"Свернуть":"Collapse"):(ru?"Сделки и стакан":"Trades & depth")}</button>
    </div>}
    <div className="vcd-live-overview" data-vcd-live-overview data-trade-authorized="false">
      <div data-current={!!currentTrade}><small>{ru?"Последняя сделка":"Last trade"}</small><strong>{currentTrade?formatVetoPrice(currentTrade.price):"—"}</strong><span>{currentTrade?quote+" · "+new Date(currentTrade.time).toISOString().slice(11,19)+" UTC":(ru?"Нет свежих сделок":"No fresh executions")}</span></div>
      <div data-current={tradesCurrent&&total>0}><small>{ru?"Покупки · до 60 с":"Buy share · up to 60s"}</small><strong>{total>0?number(buyShare*100,0)+"%":"—"}</strong><span>{total>0?amount(total,quote):(ru?"Нет выборки":"Sample unavailable")}</span></div>
      <div data-current={ratio!==null}><small>{ru?"Глубина Bid · 5 уровней":"Bid depth · 5 levels"}</small><strong>{ratio!==null?number(ratio*100,0)+"%":"—"}</strong><span>{ru?"Наблюдаемые заявки":"Displayed orders"}</span></div>
      <div data-current={sessionCvd.status==="OBSERVED"}><small>{ru?"CVD сессии":"Session CVD"}</small><strong>{sessionCvd.status==="OBSERVED"&&sessionCvd.deltaQuote!==null?(sessionCvd.deltaQuote>0?"+":"")+amount(sessionCvd.deltaQuote,quote):"—"}</strong><span>{ru?"Только это подключение":"This connection only"}</span></div>
    </div>
    <div className="vcd-live-receipt" aria-label={ru?"Свежесть источников":"Feed freshness"}>
      <span data-current={tradesCurrent}>{ru?"Сделки":"Trades"} · {freshness(tradesCurrent,state.tradesAt)}</span>
      <span data-current={bookCurrent}>L2 · {freshness(bookCurrent,state.bookAt)}</span>
      <span>Hyperliquid · {ru?"Публичный поток":"Public feed"}</span>
    </div>
    <button type="button" className="v126-contradiction-radar"
      data-v126-radar={pulse.kind} data-v126-pairing={pairing.state}
      aria-label={ru?"Открыть проверку потока сделок и L2":"Inspect observed trades versus L2"}
      onClick={()=>{setExpanded(true);setView("flow");}}>
      <span className="v126-radar-title"><ArrowLeftRight size={15}/>
        {ru?"Баланс сделок и стакана":"Trade flow vs depth"} <small>· {ru?"Проверка расхождений":"Contradiction Radar"}</small></span>
      <strong>{pulse.kind==="UNAVAILABLE"?(ru?"НЕДОСТАТОЧНО ДАННЫХ":"DATA WITHHELD"):
        pulse.kind==="DIVERGENT"?(ru?"Агрессивные сделки и глубина стакана расходятся":"Aggressive trades and displayed depth diverge"):
        pulse.kind==="MIXED"?(ru?"Однозначного совпадения нет":"No clear alignment"):
        (ru?"Наблюдаемый баланс совпадает":"Observed imbalance aligns")}</strong>
      {pulse.kind!=="UNAVAILABLE"&&<span className="vcd-radar-comparison">{ru?"Покупки":"Buys"} {number(pulse.tradeShare*100,0)}% · Bid {number(pulse.bookShare*100,0)}%</span>}
      <small>{pairingLabel(pairing.state,ru)}
        {" · "}{ru?"Стакан показывает заявки, не будущие исполнения. Не торговый сигнал.":"Displayed orders are not future executions. Not a trading signal."}</small>
      <ChevronDown size={15} aria-hidden="true"/>
    </button>
    {expanded && <div className="v54-details">
      <div className="v54-details-head">
        <div className="v54-choices" role="group" aria-label={ru?"Представление потока":"Market flow view"}>
          {([
            ["flow",ru?"Поток":"Flow"],["trades",ru?"Сделки":"Trades"],
            ["book",ru?"Стакан":"Book"],
            ["volume",ru?"Объём по цене":"Volume at price"],
            ["decision",ru?"Контекст решения":"Decision context"],
            ["derivatives",ru?"Деривативы":"Derivatives"],
            ["research",ru?"История":"Historical research"],
          ] as const).map(([id,label])=>
            <button type="button" key={id} aria-pressed={view===id}
              onClick={()=>setView(id)}>{label}</button>)}
        </div>
        <button className="v54-sound" type="button" aria-pressed={sound}
          onClick={()=>{
            played.current=state.latestEvent?.id??null;
            if(!sound && typeof AudioContext!=="undefined"){
              try{
                audioRef.current??=new AudioContext();
                void audioRef.current.resume();
              }catch{/* Blocked audio never affects market observation. */}
            }
            setSound(v=>!v);
          }}
          title={ru?"Звук только для новых значимых событий":"Sound for new significant events only"}>
          {sound?<Bell size={14}/>:<BellOff size={14}/>}
          <span>{ru?(sound?"Звук включён":"Без звука"):(sound?"Sound on":"Muted")}</span>
        </button>
      </div>
      <div className="v55-source-strip" role="group"
        aria-label={ru?"Проверка актуальности независимых источников":"Independent feed freshness"}>
        <span data-v55-current={tradesCurrent?"true":"false"}>
          <i aria-hidden="true"/>{ru?"Сделки":"Trades"}
          {tradesCurrent && state.tradesAt!==null ?
            " · "+Math.max(0,Math.floor((Date.now()-state.tradesAt)/1000))+(ru?" с":"s") : " · —"}
        </span>
        <span data-v55-current={bookCurrent?"true":"false"}>
          <i aria-hidden="true"/>{ru?"Стакан L2":"L2 book"}
          {bookCurrent && state.bookAt!==null ?
            " · "+Math.max(0,Math.floor((Date.now()-state.bookAt)/1000))+(ru?" с":"s") : " · —"}
        </span>
        <span className="v55-source-venue">Hyperliquid</span>
      </div>
      {currentTrade && <p>
        {ru ? "Последняя наблюдаемая сделка" : "Last observed trade"} · {formatVetoPrice(currentTrade.price)} {quote}
        {" · "}<time dateTime={new Date(currentTrade.time).toISOString()}>
          {new Date(currentTrade.time).toISOString().slice(11, 19)} UTC
        </time>
      </p>}
      {view==="flow" && <div className="v54-flow">
        <div className="v54-flow-head"><span>{ru?"Исполненные сделки · окно до 60 с":"Executed trades · up to 60s"}</span>
          <b>{total>0?amount(total,quote):"—"}</b></div>
        <div className="v54-balance" data-empty={total===0?"true":"false"} role="img"
          aria-label={ru?"Доля агрессивных покупок среди наблюдаемых сделок":"Observed aggressive buy share"}>
          <span style={{width:(buyShare*100)+"%"}}/>
        </div>
        <div className="v54-flow-foot">
          <span>{ru?"Покупки":"Buys"} · {total>0?number(buyShare*100,0)+"%":"—"}</span>
          <span>{ru?"Продажи":"Sells"} · {total>0?number((1-buyShare)*100,0)+"%":"—"}</span>
        </div>
        <section className="v71-depth-dynamics" data-v54-volume-intensity={volumeReady?"OBSERVED":"WITHHELD"}>
          <div className="v71-liquidity-wall-head">
            <strong>{ru?"VETO / АНАЛИЗ ОБЪЁМА":"VETO / VOLUME INTELLIGENCE"}</strong>
            <small>{ru?"5 с / медиана 8 окон":"5s / median of 8 windows"}</small>
          </div>
          {volumeReady?<><div className="v71-depth-grid">
            <div data-v54-volume-burst={String(volume.volumeBurst)}>
              <small>{ru?"Объём исполнений":"Executed notional"}</small>
              <b>{number(volume.volumeRatio!,2)}×</b>
              <small>{amount(volume.quoteVolume!,quote)} / {amount(volume.baselineQuote!,quote)}</small>
              <small>{volume.volumeBurst?(ru?"Порог всплеска достигнут":"Burst threshold reached"):(ru?"Порог не достигнут":"Below burst threshold")}</small>
            </div>
            <div data-v54-count-burst={String(volume.countBurst)}>
              <small>{ru?"Интенсивность сделок":"Execution intensity"}</small>
              <b>{number(volume.countRatio!,2)}×</b>
              <small>{number(volume.tradeCount!,0)} / {number(volume.baselineCount!,1)} {ru?"сделок":"trades"}</small>
              <small>{volume.countBurst?(ru?"Порог всплеска достигнут":"Burst threshold reached"):(ru?"Порог не достигнут":"Below burst threshold")}</small>
            </div>
          </div><small>{new Date(volume.from!).toISOString().slice(11,19)}–{new Date(volume.to!).toISOString().slice(11,19)} UTC</small></>:<p>{volumeLabel}</p>}
          <p>{ru?"Наблюдаемый поток этой сессии; запоздавшие сделки могут изменить значения. Порог 3×, не статистическая вероятность или торговый сигнал.":"Observed session sample; late trades may revise values. 3× threshold, not a statistical probability or trade signal."}</p>
        </section>
        <div className="v68-cvd" data-v68-cvd data-v68-cvd-state={sessionCvd.status}
          aria-label={ru?"Наблюдаемый накопленный объём исполнений":"Observed cumulative execution volume delta"}>
          <div className="v68-cvd-heading">
            <strong>VETO / OBSERVED CVD</strong>
            <small>{ru?"За эту сессию":"This connection only"}</small>
          </div>
          {sessionCvd.status==="OBSERVED" && sessionCvd.deltaQuote!==null ? <>
            <div className="v68-cvd-primary">
              <strong data-v68-cvd-direction={sessionCvd.direction}>
                {sessionCvd.direction==="BUY"?"+":sessionCvd.direction==="SELL"?"−":""}
                {amount(Math.abs(sessionCvd.deltaQuote),quote)}
              </strong>
              <span>{ru?"Разница покупок и продаж":"Buys minus sells"}</span>
            </div>
            <div className="v68-cvd-stats">
              <span>{ru?"Куплено":"Bought"} <b>{amount(sessionCvd.buyQuote!,quote)}</b></span>
              <span>{ru?"Продано":"Sold"} <b>{amount(sessionCvd.sellQuote!,quote)}</b></span>
            </div>
            <small>{sessionCvd.tradeCount} {ru?"наблюдаемых сделок":"observed trades"}
              {" · "}{sessionCvd.coverageSeconds} {ru?"сек. наблюдения":"sec observation"}</small>
          </> : <p>{ru
            ?"Нет непрерывного подтверждённого потока исполнений. Значение скрыто."
            :"No continuously verified execution stream. Value withheld."}</p>}
          <p className="v68-cvd-footnote">{ru
            ?"Только сделки, полученные с момента подключения. Не биржевой CVD за всё время: при потере связи отсчёт начинается заново. Не торговый сигнал."
            :"Only executions received since connection. Not exchange-wide CVD: session resets after any feed gap. Not a trading signal."}</p>
        </div>
        <div className="v55-pulse" data-v55-pulse={pulse.kind}
          role="status" aria-live="off">
          <div className="v55-pulse-head">
            <Activity size={13} aria-hidden="true"/><strong>VETO PULSE</strong>
            <span>{pulse.kind==="UNAVAILABLE"?"—":
              pulse.kind==="DIVERGENT"?(ru?"РАСХОЖДЕНИЕ":"DIVERGENCE"):
              pulse.kind==="MIXED"?(ru?"СМЕШАННО":"MIXED"):
              (ru?"СОГЛАСИЕ":"ALIGNED")}</span>
          </div>
          <p>{pulse.kind==="UNAVAILABLE"?pairingLabel(pairing.state,ru):pulseLabel(pulse.kind,ru)}</p>
          {pulse.kind!=="UNAVAILABLE" &&
            <small>{ru?"Доля агрессивных покупок":"Aggressive buy share"} {number(pulse.tradeShare*100,0)}% ·
              {" "}{ru?"Доля заявок на покупку в L2 (5 уровней)":"L2 bid depth share (5 levels)"} {number(pulse.bookShare*100,0)}% ·
              {" "}{pairing.tradeCount}{ru?" сделок в выборке":" sampled trades"} · {ru?"разница времени":"time gap"} {number((pairing.pairLagMs??0)/1000,2)} s</small>}
          <small>{ru?"Для повторной проверки нужны новые свежие сделки и снимок L2, согласованные по времени. Выборка не равна полному потоку биржи.":"Recheck with new fresh trades and a time-paired L2 snapshot. This sample is not the complete exchange feed."}</small>
        </div>
        <p>{ru?"Только сделки, наблюдаемые во время открытой страницы. Совпадение потоков не прогноз и не торговый сигнал.":
          "Only trades observed while the page is open. Not exchange-wide CVD or a signal."}</p>
      </div>}
      {view==="decision" && <div className="v72-decision-stack">
        <VetoDecisionResearchPanel
          symbol={symbol} quote={quote} market={market} chart={chart}
          pulse={pulse} liquidity={liquidity} candles={candles} interval={interval}
          enabled={enabled} feedLive={live} ru={ru}/>
        <VetoDecisionEvidenceChain
          symbol={symbol} market={market} chart={chart} pulse={pulse} cvd={sessionCvd}
          enabled={enabled} ru={ru} onAsk={onAsk}/>
      </div>}
      {view==="research" && <><p className="v54-empty">{ru?"Историческая проверка по закрытым свечам; не текущий поток сделок.":"Historical closed-bar research, not current trade flow."}</p><Suspense fallback={<p className="v54-empty">{ru?"Загружаю исследование…":"Loading research…"}</p>}>
        <VetoLevelBenchmarkPanel candles={candles} interval={interval} enabled={enabled} ru={ru}/>
      </Suspense></>}
      {view==="derivatives" && <Suspense fallback={<p className="v54-empty">{ru?"Загружаем модуль деривативов…":"Loading derivatives module…"}</p>}>
        <VetoDerivativesPanel symbol={symbol} market={market} enabled={enabled} ru={ru}/>
      </Suspense>}
      {view==="volume" && <Suspense fallback={<p className="v54-empty">{ru?"Загрузка…":"Loading…"}</p>}>
        <VetoChartFlowDetail symbol={symbol} trades={state.flowPrints} books={state.depthFrames}
          tradesCurrent={tradesCurrent} bookCurrent={bookCurrent} now={now} ru={ru}/>
      </Suspense>}
      {view==="trades" && <div className="v54-table" data-v54-trades>
        <div className="v54-table-head"><span>{ru?"Время UTC":"UTC time"}</span>
          <span>{ru?"Цена":"Price"}</span><span>{ru?"Количество":"Size"}</span></div>
        {tradesCurrent && state.trades.length ? state.trades.filter(t=>t.symbol===symbol&&liveMarketStampCurrent(t.time,now)).slice(0,8).map(t=>
          <div className="v54-table-row" key={t.id}>
            <time dateTime={new Date(t.time).toISOString()}>{new Date(t.time).toISOString().slice(11,19)}</time>
            <strong className={t.side==="B"?"is-buy":"is-sell"}>{number(t.price,t.price<1?6:2)}</strong>
            <span>{number(t.size,4)}</span>
          </div>) : <p className="v54-empty">{ru?"Нет подтверждённых свежих сделок.":"No verified recent trades."}</p>}
      </div>}
      {view==="book" && <div className="v54-book" data-v54-book>
        {!currentBook ? <p className="v54-empty">
          {ru?"Нет актуального снимка L2-стакана.":"No current L2 book snapshot."}
        </p> : <>
          <div className="v54-book-grid">
            {([["A",currentBook.asks.slice(0,10)],["B",currentBook.bids.slice(0,10)]] as const).map(([side,levels])=>
              <div className="v54-book-side" key={side}>
                <strong>{side==="B"?"BIDS":"ASKS"}</strong>
                {levels.map(l=><div key={l.price} className="v54-book-row">
                  <span className={side==="B"?"is-buy":"is-sell"}>{number(l.price,l.price<1?6:2)}</span>
                  <span>{number(l.size,3)}</span>
                </div>)}
              </div>)}
          </div>
          <div className="v71-liquidity" data-v71-liquidity
            data-v71-liquidity-state={liquidity.state}>
            <div className="v71-liquidity-head">
              <strong>VETO / LIQUIDITY CONTEXT</strong>
              <span>{liquidity.state==="OBSERVED"
                ? (ru?"3 СНИМКА":"3 SNAPSHOTS")
                : (ru?"НЕТ ПОДТВЕРЖДЕНИЯ":"WITHHELD")}</span>
            </div>
            {sentinelCurrent&&<p data-sentinel-current={sentinelCurrent.state}>{ru?"SENTINEL LCX · текущий локальный контекст":"SENTINEL LCX · current local context"} · {sentinelCurrent.state==="LOCAL_CURRENT_OBSERVATION"?(ru?"Наблюдение V71, без архивной квитанции":"V71 observation, no archive receipt"):(ru?"Недостаточно данных":"Insufficient data")}. {ru?"Не оценка кризиса или сигнал.":"Not a crisis score or signal."}</p>}
            {liquidity.state==="OBSERVED" &&
              liquidity.bidShareWithinBand!==null &&
              liquidity.spreadBps!==null &&
              liquidity.bidQuoteWithinBand!==null &&
              liquidity.askQuoteWithinBand!==null ? <>
              <div className="v71-liquidity-summary">
                <div><small>{ru?"Bid в пределах ±50 bps":"Bid within ±50 bps"}</small>
                  <b>{amount(liquidity.bidQuoteWithinBand,quote)}</b></div>
                <div><small>{ru?"Ask в пределах ±50 bps":"Ask within ±50 bps"}</small>
                  <b>{amount(liquidity.askQuoteWithinBand,quote)}</b></div>
                <div><small>{ru?"Bid-доля":"Bid share"}</small>
                  <b>{number(liquidity.bidShareWithinBand*100,1)}%</b></div>
                <div><small>{ru?"Спред":"Spread"}</small>
                  <b>{number(liquidity.spreadBps,2)} bps</b></div>
              </div>
              <div className="v71-liquidity-wall-head">
                <strong>{ru?"Повторяющиеся ценовые уровни":"Recurring quoted price levels"}</strong>
                <small>{ru?"Видны во всех 3 снимках":"Present in all 3 snapshots"}</small>
              </div>
              {liquidity.walls.length ? <div className="v71-liquidity-walls">
                {liquidity.walls.map(w=><div className="v71-liquidity-wall"
                  key={w.side+":"+w.price} data-v71-wall-side={w.side}>
                  <span>{w.side==="BID"?"BID":"ASK"} · {number(w.price,w.price<1?6:2)}</span>
                  <b>{amount(w.notionalQuote,quote)}</b>
                  <small>{number(w.distanceBps,1)} bps</small>
                </div>)}
              </div> : <p>{ru
                ?"Не найдено уровней, сохраняющихся во всех трёх снимках. Это не отсутствие ликвидности."
                :"No price level persisted across all three snapshots. This does not mean liquidity is absent."}</p>}
              <section className="v71-depth-dynamics" data-v71-depth-dynamics={dynamics.state}>
                <div className="v71-liquidity-wall-head">
                  <strong>{ru?"Динамика глубины":"Depth dynamics"}</strong>
                  {dynamics.spanMs!==null&&<small>{number(dynamics.spanMs/1000,2)} s</small>}
                </div>
                {dynamics.state==="OBSERVED"?<div className="v71-depth-grid">
                  {(["bid","ask"] as const).map(side=>{
                    const change=dynamics[side];
                    return <div key={side} data-v71-depth-side={side}>
                      <small>{side.toUpperCase()} · {change?depthLabel(change.state):(ru?"Нет общих цен":"No common prices")}</small>
                      {change&&<>
                        <b>{change.changePct>0?"+":""}{number(change.changePct,1)}%</b>
                        <small>{amount(change.firstQuote,quote)} → {amount(change.lastQuote,quote)}</small>
                        <small>{change.matchedLevels} {ru?"общих уровней":"matched levels"}</small>
                      </>}
                    </div>;
                  })}
                </div>:<p>{dynamicsBooks.length<3?(ru?"Ожидаем 3 разнесённых по времени снимка.":"Awaiting 3 time-spaced snapshots."):dynamics.reason==="SHORT_SPAN"?
                  (ru?"Интервал наблюдения меньше 1 с.":"Observation span is under 1s."):
                  (ru?"Недостаточно сопоставимых ценовых уровней.":"Insufficient comparable price levels.")}</p>}
                <p>{ru?"Только одинаковые цены во всех трёх снимках. Изменение объёма не доказывает отмену, исполнение или манипуляцию.":"Only identical prices across all three snapshots. Depth changes do not establish cancellations, fills or manipulation."}</p>
              </section>
              <section className="v71-depth-dynamics" data-v71-anomalies={anomalies.length} data-v71-anomaly-state={anomalyCoverage.state}>
                <div className="v71-liquidity-wall-head"><strong>{ru?"Значимые изменения L2":"Material L2 changes"}</strong><small>{ru?"Пороговые наблюдения":"Threshold observations"}</small></div>
                {anomalies.length?<div className="v71-depth-grid">{anomalies.map(event=>
                  <div key={event.kind} data-v71-anomaly={event.kind}>
                    <small>{anomalyLabel(event.kind)}</small>
                    <b>{event.unit==="BPS"?number(event.from,2)+" → "+number(event.to,2)+" bps":amount(event.from,quote)+" → "+amount(event.to,quote)}</b>
                    <small>{new Date(event.observedAt).toISOString().slice(11,19)} UTC</small>
                  </div>)}</div>:<p>{anomalyCoverage.state==="WITHHELD"?(ru?"Недостаточно подтверждённых снимков для проверки изменений.":"Insufficient verified snapshots to assess changes."):(ru?"В доступной выборке пороговые изменения не обнаружены; это не подтверждение спокойного рынка.":"No threshold events in the available sample; this does not establish a calm market.")}</p>}
                {anomalyCoverage.state==="PARTIAL"&&<p data-v71-partial-coverage>{ru?"Частичная проверка:":"Partial coverage:"} {(["bid","ask","spread"] as const).filter(k=>!anomalyCoverage[k]).map(k=>k==="spread"?(ru?"спред":"spread"):k.toUpperCase()).join(", ")} {ru?"— недостаточно сопоставимых данных.":"— insufficient comparable data."}</p>}
                <p>{ru?"Не статистическая оценка аномальности и не сигнал сделки.":"Not a statistical anomaly score or trade signal."}</p>
              </section>
              <small className="v71-liquidity-source">
                Hyperliquid L2 · {new Date(liquidity.observedFrom!).toISOString().slice(11,19)}
                {"–"}{new Date(liquidity.observedTo!).toISOString().slice(11,19)} UTC
              </small>
            </> : <p>{ru
              ?"Нужны три последовательных актуальных снимка L2. Если поток пропал, результаты скрываются."
              :"Three sequential current L2 snapshots required. The result is withheld on any feed gap."}</p>}
            <p className="v71-liquidity-disclaimer">{ru
              ?"Наблюдаемая лимитная ликвидность может быть отменена. Это НЕ карта стопов или ликвидаций, не обещание исполнения и не сигнал сделки."
              :"Observed resting orders can be cancelled. NOT a stop/liquidation map, execution guarantee or trade signal."}</p>
          </div>
          <p>{ru?"L2-заявки могут быть отменены. Перекос не доказывает намерение участников.":
            "Resting L2 orders can be cancelled. Depth imbalance does not prove trader intent."}
            {ratio!==null && Number.isFinite(ratio)?" · Bid "+number(ratio*100,0)+"%":""}</p>
        </>}
      </div>}
      <div className="v54-footer">
        <span><Waves size={13} aria-hidden="true"/> Hyperliquid · {ru?"Только чтение":"Read only"}</span>
        <button type="button" onClick={onAsk}><MessageCircle size={14} aria-hidden="true"/>
          {ru?"Спросить VETO":"Ask VETO"}</button>
      </div>
      {state.history.length>0 && <details className="v54-history">
        <summary><Activity size={13} aria-hidden="true"/>
          {ru?"Журнал событий":"Event history"} · {state.history.length}</summary>
        <ol>{state.history.map(e=><li key={e.id}>
          <time dateTime={new Date(e.observedAt).toISOString()}>
            {new Date(e.observedAt).toISOString().slice(11,19)} UTC
          </time> · {eventLabel(e,ru,quote)}
        </li>)}</ol>
      </details>}
    </div>}
  </section>;
}
