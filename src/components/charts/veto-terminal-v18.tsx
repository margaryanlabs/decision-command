import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { VetoMarketPicker } from "./veto-market-picker";
import type {WorkspaceInterval,WorkspaceSize} from "@/domain/chart-workspace";
import {VetoProfessionalTimeframes} from "./veto-professional-timeframes";
import type { ChartMarketCatalog } from "@/data/market/market-intelligence";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import { closedDay } from "@/domain/chart-session-summary";
import { buildChartSourceReceipt, chartReceiptUtc, chartReceiptElapsed } from "@/domain/chart-source-receipt";
import {
  Activity, ArrowUpRight, BarChart3, BellRing, ChartCandlestick, ChevronDown, Clock3, Crosshair, MessageSquare,
  Globe2, Layers3, Columns2, Maximize2, MoreHorizontal, RefreshCw, ShieldCheck, SlidersHorizontal, Sparkles,
  TrendingDown, TrendingUp,
} from "lucide-react";
import type { AutoChartInterval, AutoChartResult } from "@/domain/auto-chart-analysis";
import type { ChartScenario } from "@/domain/chart-scenarios";
import { buildVetoNow, type VetoNowCondition } from "@/domain/veto-charts-now";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { resolveVerifiedSelectedMarket } from "@/domain/veto-market-catalog";
import { VetoLiveMidQuote, type useChartMidQuote } from "./veto-live-mid-quote";
import { V60_VISUAL_DESCRIPTIONS, type V60VisualMode } from "@/domain/veto-charts-v60-display";
import {v198ChartMoreActions} from "@/domain/veto-charts-v198-mobile-commands";
import "./veto-charts-v60-display.css";

export type TerminalSymbol = string;
const timeframes: AutoChartInterval[] = ["5m", "15m", "1h", "4h", "1d"];
const number = formatVetoPrice;

export function VetoTerminalHeader({ actions }: { actions: ReactNode }) {
  return <header className="v18-header" data-v18-header>
    <a href="/" className="v18-brand" aria-label="VETO Charts — главная страница">
      <img src="/veto-mark.svg" width={33} height={33} alt="" />
      <span><strong>VETO</strong><small>INTELLIGENCE</small></span>
    </a>
    <span className="v18-header-edition">VETO Charts</span>
    <Link to="/eye-lite" className="v18-eye-lite-link" aria-label="Open VETO Eye"><Globe2 size={15} aria-hidden="true"/><span>VETO Eye</span></Link>
    <div className="v18-header-actions">{actions}</div>
  </header>;
}

export function VetoTerminalMarket({
  ru, symbol, interval, result, replaying, loading, failed, fetchedAt, now, onMarket, onRefresh, onFocus, focus,
  markets, catalogStatus, perpOk, spotOk, binanceSpotOk = false, binanceUsdmOk = false,
  catalogSources, onRetryCatalog, condition, liveMid, professionalPreview=false,onResearchTimeframe,compact=false,chartActions,assetOpen,onAssetOpenChange,timeframeOpen,onTimeframeOpenChange,
}: {
  ru: boolean; symbol: TerminalSymbol; interval: AutoChartInterval; professionalPreview?:boolean; compact?:boolean; chartActions?:ReactNode;
  onResearchTimeframe?:(tf:WorkspaceInterval)=>void;
  assetOpen?:boolean;onAssetOpenChange?:(open:boolean)=>void;
  timeframeOpen?:boolean;onTimeframeOpenChange?:(open:boolean)=>void;
  result: AutoChartResult; replaying: boolean; loading: boolean; failed: boolean;
  fetchedAt: number; now: number;
  onMarket: (s: TerminalSymbol, tf?: AutoChartInterval) => void;
  markets: readonly VetoMarket[];
  catalogStatus: "loading" | "ready" | "degraded";
  perpOk: boolean; spotOk: boolean;
  binanceSpotOk?: boolean; binanceUsdmOk?: boolean;
  catalogSources?: ChartMarketCatalog["sources"];
  condition: VetoNowCondition | null;
  liveMid: ReturnType<typeof useChartMidQuote>;
  onRetryCatalog: () => void;
  onRefresh: () => void; onFocus: () => void; focus: boolean;
}) {
  const selectedMarket = resolveVerifiedSelectedMarket(
    symbol, markets, perpOk, spotOk, binanceSpotOk, binanceUsdmOk,
  );
  const last = result.rows.at(-1);
  const receiptProvider = selectedMarket?.venue === "Binance"
    ? selectedMarket.binanceMarket === "spot"
      ? "Binance Spot /api/v3/klines"
      : "Binance USD-M /fapi/v1/klines"
    : symbol.startsWith("BINANCE:")
      ? "Binance / unverified listing"
      : "Hyperliquid / candleSnapshot";
  const receipt = buildChartSourceReceipt({
    status: result.status, replaying, loading, failed,
    fetchedAt, lastCloseTime: result.lastCloseTime, interval, now,
    provider: receiptProvider,
  });
  // A 20-bar regime return must never be presented as a one-candle move.
  // Hide the figure when the source is stale, invalid, or revalidating.
  const change = receipt.state === "ready" || receipt.state === "replay"
    ? (result.closeToOpenPct ?? null) : null;
  const day = compact && change != null ? closedDay(result,interval) : null;
  const receiptState = ({
    replay: ru ? "ИСТОРИЧЕСКИЙ СРЕЗ" : "HISTORICAL REPLAY",
    error: ru ? "ОШИБКА ИСТОЧНИКА" : "SOURCE ERROR",
    loading: ru ? "ЗАГРУЗКА" : "LOADING",
    stale: ru ? "УСТАРЕВШИЕ ДАННЫЕ" : "STALE DATA",
    ready: ru ? "ЗАКРЫТЫЕ СВЕЧИ" : "CLOSED BARS VERIFIED",
    insufficient: ru ? "НЕДОСТАТОЧНО ДАННЫХ" : "INSUFFICIENT",
  } as const)[receipt.state];
  const receiptNote = receipt.state === "replay"
    ? (ru ? "Исторический срез. Не показывает текущую цену и не является живым потоком." :
      "Historical snapshot. Not the current price or a live feed.")
    : receipt.state === "error"
      ? (ru ? "Последняя успешная выборка сохранена для изучения. Источник сейчас недоступен; не считайте цену актуальной." :
        "Last successful observation may remain on screen. Source is unavailable; do not treat this price as current.")
      : receipt.state === "stale"
        ? (ru ? "Закрытая свеча или последнее успешное обновление устарели. Аналитические выводы не подтверждены." :
          "Closed bar or last successful refresh is too old. Analysis is withheld.")
        : receipt.state === "ready"
          ? (ru ? "Получены и проверены по структуре OHLCV закрытые свечи. Это не поток котировок и не независимая аттестация биржи." :
            "Source OHLCV closed bars passed structural checks. Not a live quote or independent exchange attestation.")
          : (ru ? "Нет подтверждённой актуальной выборки для анализа." :
            "No current, validated sample is available for analysis.");
  const observed = result.lastCloseTime != null
    ? new Date(result.lastCloseTime).toLocaleString(ru ? "ru-RU" : "en-US", {
      timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    }) + " UTC" : "—";
  // The visible badge must agree with the receipt's freshness verdict.
  // READY analysis alone cannot certify an old or invalid local fetch.
  const state = ({
    replay: "REPLAY", error: "SOURCE ERROR", loading: "LOADING",
    stale: "STALE DATA", ready: "CLOSED BARS VERIFIED",
    insufficient: "INSUFFICIENT",
  } as const)[receipt.state];
  const sourceReceipt=(<details className="v18-feed v27-source-receipt"
        data-v27-source-state={receipt.state} data-v27-source-receipt>
        <summary aria-label={(ru ? "Сведения об источнике данных: " : "Data source receipt: ") + receiptState}
          title={receiptState}>
          <i aria-hidden="true"/>
          <span><strong aria-live="polite">{ru ? receiptState : state}</strong><small className="vc-terminal-observation">
            <b>{selectedMarket?.venue ?? (symbol.startsWith("BINANCE:") ? "Binance" : "Hyperliquid")}</b>
            <span aria-hidden="true">·</span>{observed}
          </small></span>
          <small className="v28-source-tag" aria-hidden="true">
            {receipt.state === "error" ? "ERR" :
              receipt.state === "stale" ? "OLD" :
              receipt.state === "loading" ? "SYNC" :
              receipt.state === "replay" ? "HIST" :
              receipt.state === "insufficient" ? (ru ? "Н/Д" : "N/A") : (ru ? "Свечи" : "Bars")}
          </small>
          <ChevronDown size={13} className="v27-source-chevron" aria-hidden="true"/>
        </summary>
        <div className="v27-source-popover">
          <strong>{ru ? "Паспорт источника" : "Source receipt"}</strong>
          <small>{receiptState}</small>
          <dl>
            <div><dt>{ru ? "Источник" : "Provider"}</dt>
              <dd data-v27-provider>{receipt.provider}</dd></div>
            <div><dt>{ru ? "Последняя закрытая свеча" : "Last closed bar"}</dt>
              <dd data-v27-last-close>{chartReceiptUtc(receipt.lastCloseTime) ?? "—"}</dd></div>
            <div><dt>{ru ? "Открытие → закрытие" : "Open → close"}</dt>
              <dd data-v172-bar-change>{change == null ? "—" : (change >= 0 ? "+" : "") + change.toFixed(3) + "%"}</dd></div>
            <div><dt>{ru ? "Пред. закрытие → закрытие" : "Previous close → close"}</dt>
              <dd data-v172-close-change>{receipt.state === "ready" || receipt.state === "replay"
                ? result.closeToPrevClosePct == null ? "—" : (result.closeToPrevClosePct >= 0 ? "+" : "") + result.closeToPrevClosePct.toFixed(3) + "%"
                : "—"}</dd></div>
            <div><dt>{ru ? "20 закрытых свечей" : "20 settled bars"}</dt>
              <dd data-v172-regime-change>{receipt.state === "ready" || receipt.state === "replay"
                ? result.regimeReturn20BarsPct == null ? "—" : (result.regimeReturn20BarsPct >= 0 ? "+" : "") + result.regimeReturn20BarsPct.toFixed(3) + "%"
                : "—"}</dd></div>
            {!replaying && <div><dt>{ru ? "С момента закрытия" : "Time since candle close"}</dt>
              <dd>{chartReceiptElapsed(receipt.closeAgeMs) ?? "—"}</dd></div>}
            <div><dt>{ru ? "Успешный ответ (локально)" : "Successful fetch (local)"}</dt>
              <dd data-v27-last-fetch>{chartReceiptUtc(receipt.fetchedAt) ?? "—"}</dd></div>
            <div><dt>{ru ? "С момента ответа" : "Time since fetch"}</dt>
              <dd data-v27-fetch-age>{chartReceiptElapsed(receipt.ageMs) ?? "—"}</dd></div>
          </dl>
          <p className="v27-source-note">{receiptNote}</p>
        </div>
      </details>);
  return <section className="v18-market" data-v18-market data-vcd-market={compact?"true":undefined}>
    <div className="v18-market-hero">
      <VetoMarketPicker ru={ru} coin={symbol} markets={markets}
        status={catalogStatus} perpOk={perpOk} spotOk={spotOk}
        binanceSpotOk={binanceSpotOk} binanceUsdmOk={binanceUsdmOk}
        {...(catalogSources === undefined ? {} : {sources: catalogSources})}
        onRetry={onRetryCatalog}
        {...(assetOpen===undefined?{}:{controlledOpen:assetOpen,onOpenChange:onAssetOpenChange!})}
        onSelect={(selected) => onMarket(selected)}/>
      <div className="v18-quote" data-v27-quote-state={receipt.state}>
        <VetoLiveMidQuote symbol={symbol}
          mid={liveMid}
          enabled={!replaying &&
            !!selectedMarket && selectedMarket.venue === "Hyperliquid"}
          ru={ru} closedPrice={result.latestPrice} closedAt={result.lastCloseTime}
          sourceState={receipt.state} interval={interval} condition={condition} compact={compact}/>
        <span data-direction={change == null ? "unknown" : change >= 0 ? "up" : "down"}>
          {change == null ? "—" : (change >= 0 ? "+" : "") + change.toFixed(2) + "%"}
          <small>{" · " + interval.toUpperCase() + (ru ? " свеча откр. → закр." : " bar open → close")}</small>
        </span>
      </div>
      {day&&<dl className="vt-day" title={ru?"24 часа до последнего закрытия":"24 hours through last close"}>
        <div><dt>{ru?"Макс. 24ч":"24h high"}</dt><dd>{number(day.high)}</dd></div>
        <div><dt>{ru?"Мин. 24ч":"24h low"}</dt><dd>{number(day.low)}</dd></div>
        <div><dt>{ru?"Объём 24ч":"24h volume"} · {selectedMarket?.base}</dt><dd>{day.volume.toLocaleString(ru?"ru":"en",{maximumSignificantDigits:6})}</dd></div>
      </dl>}
      {compact&&sourceReceipt}
      {!compact&&<div className="v18-bar-stats">
        <div><span>{ru ? "МАКС." : "HIGH"}</span><b>{number(last?.high)}</b></div>
        <div><span>{ru ? "МИН." : "LOW"}</span><b>{number(last?.low)}</b></div>
        <div><span>{ru ? "ОБЪЁМ" : "VOLUME"}</span><b>{number(last?.volume)}</b></div>
      </div>}
    </div>
    <div className="v18-market-meta">
      {professionalPreview?<VetoProfessionalTimeframes ru={ru} interval={interval} onChange={tf=>onMarket(symbol,tf)} {...(timeframeOpen===undefined?{}:{controlledOpen:timeframeOpen,onOpenChange:onTimeframeOpenChange})} {...(onResearchTimeframe?{onResearch:onResearchTimeframe}:{})}/>:<div className="v10-timeframes v18-intervals" role="group" aria-label={ru ? "Таймфрейм" : "Timeframe"}>
        {timeframes.map((tf) => <button key={tf} type="button" aria-pressed={interval === tf}
          onClick={() => onMarket(symbol, tf)}>{tf.toUpperCase()}</button>)}
      </div>}
      {compact&&chartActions}
      {!compact&&sourceReceipt}
      {!compact&&<div className="v18-market-actions">
        <button type="button" onClick={onRefresh} aria-label={ru ? "Обновить источник" : "Refresh source"}>
          <RefreshCw size={16}/>
        </button>
        <button type="button" onClick={onFocus} aria-pressed={focus}
          aria-label={ru ? "Развернуть рынок" : "Market fullscreen"}><Maximize2 size={16}/></button>
      </div>}
    </div>
  </section>;
}

export type TerminalSection = "chart" | "analysis" | "scenarios" | "history";
export function VetoTerminalTabs({ru, active, onChange, researchOnly=false}:{
  ru:boolean;active:TerminalSection;onChange:(s:TerminalSection)=>void;
  researchOnly?:boolean;
}) {
  const tabs: Array<[TerminalSection, string]> = [
    ["chart", ru ? "График" : "Chart"],
    ["analysis", ru ? "Аналитика" : "Analysis"],
    ["scenarios", ru ? "Сценарии" : "Scenarios"],
    ["history", "Time Machine"],
  ];
  return <nav className="v18-tabs" aria-label={ru ? "Рабочие разделы" : "Workspace sections"}
    data-v18-tabs>
    {tabs.map(([key,title]) => <button type="button" key={key}
      disabled={researchOnly && (key === "analysis" || key === "scenarios")}
      aria-current={active === key ? "page" : undefined}
      onClick={() => onChange(key)}>
      {key === "history" ? <Clock3 size={14}/> : null}{title}
    </button>)}
  </nav>;
}

export function VetoTerminalChartActions({
  controls,
  ru, expanded, mode, sourceLabel = "HYPERLIQUID / OHLCV", researchOnly=false, professionalPreview=false, compact=false,
  secondaryOpen=false, onSecondaryOpenChange=()=>{},
  modeMenuOpen, onModeMenuOpenChange,
  comparisonEnabled=false, comparisonAvailable=true, onCompareToggle,workspaceSize=1,stacked=false,onWorkspaceSize,
  onTools, onMode, onEvidence, onHistory, onFocus,
}:{
  controls?:ReactNode;
  ru:boolean;expanded:boolean;mode:V60VisualMode;sourceLabel?:string;professionalPreview?:boolean;compact?:boolean;
  researchOnly?:boolean;
  secondaryOpen?:boolean;
  onSecondaryOpenChange?:(open:boolean)=>void;
  modeMenuOpen?:boolean;
  onModeMenuOpenChange?:(open:boolean)=>void;
  comparisonEnabled?:boolean;
  comparisonAvailable?:boolean;
  onCompareToggle?:(()=>void)|undefined;
  workspaceSize?:WorkspaceSize;
  stacked?:boolean;
  onWorkspaceSize?:(size:WorkspaceSize,stacked?:boolean)=>void;
  onTools:()=>void;onMode:(mode:V60VisualMode)=>void;
  onEvidence:()=>void;onHistory:()=>void;onFocus:()=>void;
}) {
  // Keep standalone/research embedding functional if no parent coordinator
  // is supplied. The chart workspace itself provides both controlled props.
  const [localModeOpen,setLocalModeOpen]=useState(false);
  const menuOpen=modeMenuOpen??localModeOpen;
  const setMenuOpen=onModeMenuOpenChange??setLocalModeOpen;
  const menuRef=useRef<HTMLDivElement>(null);
  const modeTriggerRef=useRef<HTMLButtonElement>(null);
  const moreOpen=secondaryOpen;
  const setMoreOpen=onSecondaryOpenChange;
  const moreRef=useRef<HTMLDivElement>(null);
  const moreTriggerRef=useRef<HTMLButtonElement>(null);
  const secondaryActions=v198ChartMoreActions(researchOnly);
  useEffect(()=>{
    if(!menuOpen)return;
    const outside=(event:PointerEvent)=>{
      if(menuRef.current&&!menuRef.current.contains(event.target as Node))setMenuOpen(false);
    };
    const escape=(event:KeyboardEvent)=>{
      if(event.key!=="Escape")return;
      if(event.defaultPrevented)return;
      event.preventDefault();
      event.stopPropagation();
      setMenuOpen(false);
      modeTriggerRef.current?.focus({preventScroll:true});
    };
    document.addEventListener("pointerdown",outside,true);
    document.addEventListener("keydown",escape);
    return()=>{document.removeEventListener("pointerdown",outside,true);
      document.removeEventListener("keydown",escape);};
  },[menuOpen]);
  useEffect(()=>{
    if(!moreOpen)return;
    const outside=(event:PointerEvent)=>{
      if(moreRef.current&&!moreRef.current.contains(event.target as Node))setMoreOpen(false);
    };
    const escape=(event:KeyboardEvent)=>{
      if(event.key!=="Escape")return;
      if(event.defaultPrevented)return;
      event.preventDefault();
      event.stopPropagation();
      setMoreOpen(false);
      moreTriggerRef.current?.focus({preventScroll:true});
    };
    const mobile=window.matchMedia("(max-width:700px)");
    const resize=()=>{if(!mobile.matches)setMoreOpen(false);};
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    mobile.addEventListener("change",resize);
    return()=>{
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("keydown",escape);
      mobile.removeEventListener("change",resize);
    };
  },[moreOpen]);
  const profile=(choice:V60VisualMode)=>choice==="clean"?(ru?"Цена":"Price"):choice==="smart"?(ru?"Структура":"Structure"):(ru?"Анализ":"Research");
  return <div className="v18-chart-tools" data-v18-chart-tools data-vcp-command-bar={professionalPreview ? "true" : undefined}>
    {!compact&&<span className="v18-chart-caption"><strong>{ru ? "График рынка" : "Market chart"}</strong>
      <small>{sourceLabel}</small>
    </span>}
    <div className="v18-chart-buttons">
      {controls}
      {compact&&!controls&&<span className="vcd-candle-kind" title={ru?"Свечной график":"Candlestick chart"} aria-label={ru?"Свечной график":"Candlestick chart"}><ChartCandlestick size={16}/></span>}
      {professionalPreview && <div className="vcp-mode-switch" role="group" aria-label={ru ? "Режим графика" : "Chart display mode"} data-vcp-mode-switch>
        {(["clean","smart","pro"] as V60VisualMode[]).map(choice => <button key={choice} type="button"
          data-vcp-mode={choice} aria-pressed={mode===choice}
          title={V60_VISUAL_DESCRIPTIONS[choice][ru?"ru":"en"]}
          onClick={()=>{setMenuOpen(false);setMoreOpen(false);onMode(choice);}}>
          {profile(choice)}
        </button>)}
      </div>}
      {(!professionalPreview||compact)&&<div className={"v60-mode-anchor"+(professionalPreview?" vcd-compact-mode":"")} ref={menuRef} data-v60-mode-picker>
        <button type="button" ref={modeTriggerRef}
          data-v60-mode-trigger data-v60-active-mode={mode}
          title={ru?"Режимы: Цена / Структура / Анализ":"Modes: Price / Structure / Research"}
          aria-label={ru?"Режим графика · Цена / Структура / Анализ":"Chart display mode · Price / Structure / Research"}
          aria-expanded={menuOpen} aria-controls="v60-mode-options"
          onClick={()=>{setMoreOpen(false);setMenuOpen(!menuOpen);}}>
          {compact?<><span>{profile(mode)}</span><ChevronDown size={12}/></>:<Layers3 size={18}/>}
        </button>
        <div id="v60-mode-options" className="v60-mode-menu" role="group"
          aria-label={ru?"Выбор режима графика":"Choose chart display mode"}
          hidden={!menuOpen} data-v60-mode-menu>
          <div className="v60-mode-heading">
            <strong>{ru?"ВИД ГРАФИКА":"CHART DISPLAY"}</strong>
            <button type="button" className="v60-mode-close"
              aria-label={ru?"Закрыть меню графика":"Close chart mode menu"}
              onClick={()=>{setMenuOpen(false);modeTriggerRef.current?.focus({preventScroll:true});}}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {(["clean","smart","pro"] as V60VisualMode[]).map(choice=>(
            <button key={choice} type="button" data-v60-option={choice}
              aria-pressed={mode===choice}
              onClick={()=>{onMode(choice);setMenuOpen(false);modeTriggerRef.current?.focus({preventScroll:true});}}>
              <span>{profile(choice)}</span>
              <small>{V60_VISUAL_DESCRIPTIONS[choice][ru?"ru":"en"]}</small>
            </button>
          ))}
          <p>{ru?"Режим меняет только отображение, не рыночные данные.":"Display only; source prices never change."}</p>
        </div>
      </div>}
      <button type="button" title={ru?"Настройки графика":"Chart settings"} onClick={onTools} aria-expanded={expanded} aria-controls="v16-advanced-controls"
        aria-label={compact?(ru?"Настройки графика":"Chart settings"):(ru ? "Инструменты и индикаторы" : "Tools and indicators")}><SlidersHorizontal size={18}/></button>
      <button type="button" data-v198-desktop-secondary="evidence" disabled={researchOnly}
        title={researchOnly
          ? (ru ? "Торговые решения VETO здесь ещё не подключены. Технические слои доступны."
                : "VETO trading decisions are not connected here. Technical layers work.")
          : (ru ? "Открыть доказательства" : "Open evidence")}
        onClick={onEvidence} aria-label={ru ? "Доказательства" : "Evidence"}>
        <ShieldCheck size={18}/>
      </button>
      {compact&&onWorkspaceSize?<label className="vcd-layout-selector" title={ru?"Компоновка графиков":"Chart layout"}>
        <Columns2 size={16} aria-hidden="true"/>
        <select data-vcd-layout-selector aria-label={ru?"Количество графиков":"Chart layout"} value={workspaceSize===2&&stacked?"stack":workspaceSize} disabled={!comparisonAvailable} onChange={e=>{if(e.currentTarget.value==="stack")return onWorkspaceSize(2,true);const n=Number(e.currentTarget.value);if(n===1||n===2||n===4)onWorkspaceSize(n);}}>
          <option value="1">{ru?"Один":"Single"}</option>
          <option value="2">{ru?"Рядом":"Side by side"}</option>
          <option value="stack">{ru?"По вертикали":"Stacked"}</option>
          <option value="4">{ru?"Сетка 2 × 2":"Quad"}</option>
        </select>
      </label>:onCompareToggle && <button type="button" data-comparison-toggle aria-pressed={comparisonEnabled}
        aria-label={ru ? (comparisonEnabled ? "Закрыть дополнительные графики" : "Открыть второй график") :
          (comparisonEnabled ? "Close comparison charts" : "Open comparison chart")}
        title={ru ? (comparisonEnabled ? "Закрыть сравнение" : "Сравнить графики") :
          (comparisonEnabled ? "Close comparison" : "Compare charts")}
        disabled={!comparisonAvailable} onClick={onCompareToggle}>
        <Columns2 size={18} aria-hidden="true"/>
      </button>}
      <button type="button" data-v198-desktop-secondary="history"
        title={ru?"Машина времени":"Time Machine"} onClick={onHistory} aria-label="Time Machine"><Clock3 size={18}/></button>
      <button type="button" data-v198-desktop-secondary="focus"
        title={ru?"На весь экран":"Focus chart"} onClick={onFocus} aria-label={ru ? "Развернуть график" : "Focus chart"}>
        <Maximize2 size={18}/>
      </button>
      <div className="v198-mobile-more-anchor" ref={moreRef} data-v198-mobile-tools>
        <button type="button" ref={moreTriggerRef}
          aria-label={ru?"Дополнительные действия графика":"More chart actions"}
          aria-expanded={moreOpen} aria-controls="v198-mobile-more-actions"
          title={ru?"Доказательства, история и фокус":"Evidence, Time Machine and focus"}
          onClick={()=>{setMenuOpen(false);setMoreOpen(!moreOpen);}}>
          <MoreHorizontal size={19} aria-hidden="true"/>
        </button>
        <div id="v198-mobile-more-actions" className="v198-mobile-more-menu"
          role="group" aria-label={ru?"Дополнительные действия графика":"More chart actions"}
          hidden={!moreOpen} data-v198-more-menu>
          <strong>{ru?"ДЕЙСТВИЯ С ГРАФИКОМ":"CHART ACTIONS"}</strong>
          {secondaryActions.map(action=>(
            <button type="button" key={action.id}
              disabled={!action.enabled} data-v198-action={action.id}
              title={action.enabled?undefined:
                (ru?"Сценарии VETO недоступны для этого рынка":
                  "VETO scenarios are not available for this market")}
              onClick={()=>{
                if(!action.enabled)return;
                setMoreOpen(false);
                if(action.id==="evidence")onEvidence();
                else if(action.id==="history")onHistory();
                else onFocus();
              }}>
              {action.id==="evidence"?<ShieldCheck size={17} aria-hidden="true"/>:
               action.id==="history"?<Clock3 size={17} aria-hidden="true"/>:
               <Maximize2 size={17} aria-hidden="true"/>}
              <span>{action.id==="evidence"?(ru?"Доказательства":"Evidence"):
                action.id==="history"?"Time Machine":
                (ru?"Фокус на графике":"Chart focus")}</span>
            </button>
          ))}
          <small>{ru?"Эти действия не открывают сделки.":"These actions never place trades."}</small>
        </div>
      </div>
    </div>
  </div>;
}

export function VetoTerminalIntelligence({
  ru, result, observedBars, evidenceCount, scenarios, selectedScenarioId, selectedObjectLabel,
  replaying, sliceKey, venue, interval, historicalViewport,
  onEvidence, onAnalyze, onAsk, onScenarios, onWatch, onScenario, onFollowScenario, embedded=false,
}: {
  ru:boolean;result:AutoChartResult;observedBars:number;evidenceCount:number;replaying:boolean;sliceKey:string;embedded?:boolean;
  venue:string|null;interval:AutoChartInterval;historicalViewport:boolean;
  scenarios:ChartScenario[];selectedScenarioId:string|null;selectedObjectLabel:string|null;
  onEvidence:()=>void;onAnalyze:()=>void;onAsk:()=>void;onScenarios:()=>void;
  onWatch:()=>void;
  onScenario:(s:ChartScenario)=>void;
  onFollowScenario:(s:ChartScenario)=>void;
}) {
  const ready = result.status === "READY";
  // A trader's first phone screen should show the observed condition and
  // actionable evidence, not multiple repetitive metric stacks. Secondary
  // indicators remain available with one explicit, reversible disclosure.
  const [compactReview, setCompactReview] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width:900px)").matches,
  );
  const [moreContextOpen, setMoreContextOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width:900px)");
    const update = () => setCompactReview(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const contextVisible = (!embedded && !compactReview) || moreContextOpen;
  const now = buildVetoNow(result, scenarios, replaying, sliceKey);
  const nearest = now.nearest;
  const followable = now.followable;
  // Never quietly set a Watch on a different price from the one shown as
  // the NEAREST CONDITION. Explicitly name any actionable alternative.
  const followingAlternative = nearest != null && followable != null &&
    nearest.id !== followable.id;
  const upper = scenarios.find((s) => s.direction === "ABOVE");
  const lower = scenarios.find((s) => s.direction === "BELOW");
  const bias = !ready ? (ru ? "Не подтверждено" : "Withheld")
    : result.direction === "UP" ? (ru ? "Восходящий" : "Bullish")
    : result.direction === "DOWN" ? (ru ? "Нисходящий" : "Bearish")
    : (ru ? "Диапазон" : "Range");
  const structure = !ready ? (result.status==="STALE"?(ru?"Данные устарели":"Stale data"):(ru?"Недостаточно данных":"Insufficient data"))
    : result.direction === "UP" ? (ru ? "Структура роста" : "Rising structure")
    : result.direction === "DOWN" ? (ru ? "Структура снижения" : "Falling structure")
    : (ru ? "Консолидация" : "Consolidation");
  return <section className="v18-insight" data-v18-insight aria-label="VETO Intelligence">
    <header className="v18-insight-header" hidden={embedded}>
      {!embedded&&<div className="v18-insight-title">
        <img src="/veto-mark.svg" width={25} height={25} alt=""/>
        <div><strong>VETO Intelligence</strong><small>{ru ? "Исследовательский контекст рынка" : "Evidence-based market context"}</small></div>
      </div>}
      <span className="v18-insight-integrity"><ShieldCheck size={15}/>
        {ready ? (ru ? "СВЕЧИ ПРОВЕРЕНЫ" : "CLOSED BARS VERIFIED") :
          result.status === "STALE" ? (ru ? "СВЕЧИ УСТАРЕЛИ" : "STALE BARS") :
          (ru ? "НЕДОСТАТОЧНО ДАННЫХ" : "INSUFFICIENT DATA")}
      </span>
    </header>
    <div className="v30-now" data-v30-now data-now-state={now.state}
      aria-label={ru ? "VETO NOW: проверенные рыночные условия" : "VETO NOW: observed market conditions"}>
      <div className="v30-now-head">
        <strong><Activity size={14} aria-hidden="true"/> {embedded?(ru?"Рыночный срез":"Market snapshot"):"VETO NOW"}</strong>
        <span>{now.state === "LIVE" ? (ru ? "ПО ПРОВЕРЕННЫМ ЗАКРЫТИЯМ" : "VERIFIED CLOSED BARS")
          : now.state === "HISTORICAL" ? (ru ? "ИСТОРИЧЕСКИЙ СРЕЗ" : "HISTORICAL SLICE")
          : (ru ? "АНАЛИЗ НЕДОСТУПЕН" : "ANALYSIS WITHHELD")}</span>
      </div>
      <div className="v30-now-grid">
        <div className="v30-now-cell">
          <small>{ru ? "НАБЛЮДАЕМАЯ СТРУКТУРА" : "OBSERVED STRUCTURE"}</small>
          <strong>{now.direction === "UP" ? (ru ? "Восходящая" : "Upward")
            : now.direction === "DOWN" ? (ru ? "Нисходящая" : "Downward")
            : now.direction === "RANGE" ? (ru ? "Диапазон" : "Range")
            : (ru ? "Недостаточно данных" : "Not verified")}</strong>
          <span>{now.lastCloseTime != null
            ? [venue, interval.toUpperCase(), new Date(now.lastCloseTime).toISOString().slice(0,16).replace("T", " ") + " UTC"].filter(Boolean).join(" · ")
            : ru ? "Нет достоверного времени свечи" : "No verified candle timestamp"}</span>
        </div>
        <div className="v30-now-cell">
          <small>{ru ? "ЧЕГО ЖДЁМ" : "WHAT WE ARE WAITING FOR"}</small>
          {nearest ? <>
            <button type="button" className="v30-condition-chart" onClick={() => onScenario(nearest.scenario)}>
              {nearest.direction === "ABOVE" ? (ru ? "Выше " : "Above ") :
                (ru ? "Ниже " : "Below ")}{number(nearest.trigger)} <ArrowUpRight size={14} aria-hidden="true"/>
            </button>
            <span>{ru ? "Нужны два последовательных закрытия за уровнем" : "Two consecutive closes beyond the boundary required"}</span>
            <span>{nearest.phase === "BEYOND_BOUNDARY_UNCONFIRMED"
              ? (ru ? "Последняя свеча закрылась за уровнем" : "Last candle closed beyond the boundary")
              : (ru ? "От закрытия " : "From the close ") + interval.toUpperCase() + ": " +
                nearest.distancePct.toFixed(2) + "%" +
                (nearest.distanceAtr != null ? " · " + nearest.distanceAtr.toFixed(2) + " ATR" : "")}</span>
            {nearest.scenario.invalidation != null && Number.isFinite(nearest.scenario.invalidation) &&
              <span>{ru ? "Отмена гипотезы · " : "Invalidation · "}{number(nearest.scenario.invalidation)}</span>}
          </> : <>
            <strong>{ru ? "Нет проверенного условия" : "No verified condition"}</strong>
            <span>{ru ? "VETO не создаёт уровни без доказательств" :
              "No fabricated levels when evidence is missing"}</span>
          </>}
        </div>
      </div>
      <div className="v30-now-bottom">
        <small>{historicalViewport && now.state === "LIVE"
          ? (ru ? "График прокручен в историю. Здесь показаны условия последней свечи."
            : "The chart shows history. These conditions come from the latest closed bar.")
          : (ru ? "Наблюдение работает, пока терминал открыт" : "Watch runs while the terminal is open")}</small>
        {nearest && !nearest.watchable && now.state === "LIVE" && (
          <small role="status" data-v40-watch-target>
            {followingAlternative && followable ? (
              ru
                ? "Ближайший уровень недоступен для Watch. Проверенная альтернатива: "
                : "Nearest boundary is not watchable. Verified alternative: "
            ) : (
              ru
                ? "Этот сценарий доступен для анализа, но точный подтверждённый уровень Watch недоступен."
                : "This scenario is inspectable, but its exact verified Watch level is unavailable."
            )}
            {followingAlternative && followable &&
              (followable.direction === "ABOVE"
                ? (ru ? "выше " : "above ") : (ru ? "ниже " : "below ")) +
                number(followable.trigger)}
          </small>
        )}
        <button type="button" data-v30-follow-condition
          data-watch-trigger={followable?.trigger ?? ""}
          data-watch-direction={followable?.direction ?? ""}
          disabled={now.state !== "LIVE" || !followable}
          onClick={() => {
            if (now.state === "LIVE" && followable)
              onFollowScenario(followable.scenario);
          }}>
          <BellRing size={14} aria-hidden="true"/>
          {followingAlternative
            ? (ru ? "Следить за альтернативой" : "Follow verified alternative")
            : (ru ? "Следить за условием" : "Follow condition")}
        </button>
      </div>
    </div>
    <button type="button" className="v47-context-toggle"
      data-v47-embedded={embedded?"true":undefined}
      aria-controls="v47-market-context-details"
      aria-expanded={contextVisible}
      onClick={() => setMoreContextOpen(open => !open)}>
      <span>{ru ? "RSI · ATR · структура рынка" : "RSI · ATR · Market structure"}</span>
      <strong>{contextVisible ? (ru ? "Свернуть" : "Collapse") :
        (ru ? "Показать детали" : "Show details")}</strong>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
    <div className="v47-context-details" id="v47-market-context-details"
      data-v47-context={contextVisible ? "expanded" : "collapsed"}
      role="region" aria-label={ru ? "Дополнительные показатели рынка" : "Additional market indicators"}
      hidden={!contextVisible}>
    <div className="v19-research-brief" data-v19-research-brief>
      <div className="v19-brief-primary" hidden={embedded}>
        <span className="v19-eyebrow"><Activity size={14}/>
          {ru ? "АНАЛИТИЧЕСКИЙ ОБЗОР" : "MARKET STRUCTURE BRIEF"}</span>
        <div className="v19-brief-title" data-bias={ready ? result.direction : "UNKNOWN"}>
          {ready && result.direction === "UP" ? <TrendingUp size={23}/> :
            ready && result.direction === "DOWN" ? <TrendingDown size={23}/> :
            <Activity size={23}/>}
          <strong>{structure}</strong>
        </div>
        <p>{!ready
          ? (ru ? "Недостаточно надёжных данных для аналитического вывода." : "Source evidence is unavailable; analysis is withheld.")
          : result.direction === "UP"
            ? (ru ? "Закрытые свечи поддерживают восходящую структуру. Уровни ниже — условные сценарии, а не рекомендация." :
              "Observed closed bars support an upward structure. Conditions below are not forecasts.")
            : result.direction === "DOWN"
              ? (ru ? "Закрытые свечи поддерживают нисходящую структуру. Требуется подтверждение условий на уровнях." :
                "Observed closed bars support a downward structure. Boundary conditions require confirmation.")
              : (ru ? "Рынок остаётся в диапазоне по текущему срезу. Направление не подтверждено." :
                "The observed market remains range-bound. No directional confirmation.")}</p>
      </div>
      <div className="v19-research-metrics">
        <div hidden={embedded}><small>{ru ? "УКЛОН" : "BIAS"}</small>
          <strong data-bias={ready ? result.direction : "UNKNOWN"}>{bias}</strong>
        </div>
        <div><small>RSI · 14</small>
          <strong>{ready && result.rsi14 != null ? result.rsi14.toFixed(1) : "—"}</strong>
        </div>
        <div><small>ATR · 14</small>
          <strong>{ready && result.atr14 != null ? number(result.atr14) : "—"}</strong>
        </div>
        <div><small>{ru ? "ОБЪЕКТЫ" : "OBJECTS"}</small>
          <strong>{ready ? evidenceCount : "—"}</strong>
        </div>
      </div>
    </div>
    <div className="v18-insight-facts">
      <div><BarChart3 size={17}/><span>{ru ? "Контекст" : "Context"}</span>
        <strong>{ready ? String(observedBars) + (ru ? " закрытых свечей" : " closed bars")
          : (ru ? "Нет достоверного среза" : "Source unavailable")}</strong>
      </div>
      <div><Crosshair size={17}/><span>{ru ? "Границы" : "Boundaries"}</span>
        <strong>{upper && lower ? "R " + number(upper.trigger) + " · S " + number(lower.trigger) : "—"}</strong>
      </div>
      <div><Activity size={17}/><span>{ru ? "Объект" : "Selected"}</span>
        <strong>{selectedObjectLabel || (ru ? "Выберите линию на графике" : "Tap a chart line")}</strong>
      </div>
    </div>
    </div>
    {(!embedded||contextVisible)&&(ready && (upper || lower) ? <div className="v18-conditional-rail"
      data-v13-market-thesis data-v18-conditional-rail>
      <div className="v18-rail-label">{ru ? "УСЛОВИЯ, НЕ ПРОГНОЗ" : "CONDITIONS, NOT FORECAST"}</div>
      <div className="v18-condition-pair">
        {[upper,lower].map((s,i)=>s ?
          <button type="button" data-v13-scenario={s.direction} key={s.id}
            aria-pressed={selectedScenarioId === s.id} onClick={()=>onScenario(s)}>
            <span data-direction={s.direction}>{s.direction === "ABOVE" ? "↑" : "↓"}
              {s.direction === "ABOVE" ? (ru ? " ВЫШЕ" : " ABOVE") : (ru ? " НИЖЕ" : " BELOW")}
            </span>
            <strong>{number(s.trigger)}</strong>
          </button> : <span className="v18-condition-empty" key={i}>—</span>)}
      </div>
      <small>{ru ? "Подтверждение только по закрытым свечам" : "Confirmed by closed candles only"}</small>
    </div> : <div className="v18-conditional-empty">
      {ru ? "Подтверждённые условия пока недоступны" : "No verified conditions available"}
    </div>)}
    <div className="v18-insight-actions">
      {(!embedded||selectedObjectLabel)&&<button className="v18-insight-primary" type="button" onClick={onEvidence}>
        <Sparkles size={17}/>{embedded?(ru?"Доказательства объекта":"Selected object evidence"):(ru ? "Доказательства" : "View evidence")}<ArrowUpRight size={17}/>
      </button>}
      {!embedded&&<button type="button" onClick={onAnalyze}><BarChart3 size={16}/>{ru ? "Анализ" : "Analysis"}</button>}
      <button type="button" onClick={onScenarios}><TrendingUp size={16}/>{embedded?(ru?"К решениям":"Open decisions"):(ru ? "Сценарии" : "Scenarios")}</button>
      <button type="button" onClick={onWatch} disabled={!ready || (!upper && !lower)}
        data-v29-watch-entry><BellRing size={16}/>{ru ? "Следить" : "Watch"}</button>
      {!embedded&&<button type="button" onClick={onAsk}><MessageSquare size={16}/>Ask VETO</button>}
    </div>
    <p className="v18-insight-note">{ru ?
      "Закрытые свечи · без торговых рекомендаций · калиброванные вероятности недоступны" :
      "Closed candle research · no trading advice · no calibrated probabilities"}</p>
  </section>;
}
