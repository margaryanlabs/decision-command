import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Check,
  ChevronRight, Clock3, Copy, Crosshair, Download, Eye,
  Layers3, LockKeyhole, Maximize2, Pause, Play, RefreshCw,
  ShieldCheck, SkipBack, SkipForward, X,
} from "lucide-react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import {
  analyzeAutoChart,
  type AutoChartInterval, type AutoChartLevel, type AutoChartResult,
} from "@/domain/auto-chart-analysis";
import { buildChartReplayWindow } from "@/domain/auto-chart-replay";
import { analyzeChartStructure, type ChartStructure, type EvidenceTrendline } from "@/domain/veto-charts-structure";
import { VetoChartsIntelligencePanel } from "@/components/charts/veto-charts-intelligence-panel";
import { VetoChartsVerdictStrip } from "@/components/charts/veto-charts-verdict-strip";
import { VetoChartsMobileDock, type VetoDockTarget } from "@/components/charts/veto-charts-mobile-dock";
import { useI18n } from "@/lib/i18n";
import "./veto-charts-experience.css";

const SYMBOLS = ["BTC", "ETH", "SOL"] as const;
type SymbolName = (typeof SYMBOLS)[number];
const INTERVALS: AutoChartInterval[] = ["5m", "15m", "1h", "4h", "1d"];
type Layer = "levels" | "ema" | "fibonacci" | "pivots" | "trendlines" | "structure";
type MarketSnapshot = {
  key: string; pending: boolean; failed: boolean; rows: Candle[]; fetchedAt: number;
};
const EMPTY: MarketSnapshot = { key: "", pending: true, failed: false, rows: [], fetchedAt: 0 };
const STAGE = { left: 45, right: 1300, top: 38, bottom: 564, volumeTop: 614, volumeBottom: 670 };
const HIGHLIGHT = { support: "#a2b7b1", resistance: "#ff846b" };

const fmt = (number: number | null | undefined) => {
  if (number == null || !Number.isFinite(number)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: number < 10 ? 4 : number < 100 ? 3 : 2 }).format(number);
};
const when = (time: number | null | undefined, ru: boolean) =>
  time == null || !Number.isFinite(time) ? "—" :
    new Date(time).toLocaleString(ru ? "ru-RU" : "en-US", {
      timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    }) + " UTC";
const levelId = (level: AutoChartLevel) => level.kind + ":" + level.price;

type Geometry = {
  rows: Candle[];
  start: number;
  x: (index: number) => number;
  y: (price: number) => number;
  volume: (value: number) => number;
  barWidth: number;
  axes: number[];
  path: (values: Array<number | null>) => string;
};
function chartGeometry(result: AutoChartResult, count: number): Geometry | null {
  const rows = result.rows.slice(-count);
  if (rows.length < 2) return null;
  const start = result.rows.length - rows.length;
  const prices = rows.flatMap((c) => [c.low, c.high]);
  const rangeMin = Math.min(...prices);
  const rangeMax = Math.max(...prices);
  if (!Number.isFinite(rangeMin) || !Number.isFinite(rangeMax)) return null;
  const span = Math.max((rangeMax - rangeMin) * 1.2, rangeMax * .004);
  const middle = (rangeMax + rangeMin) / 2;
  const low = middle - span / 2;
  const high = middle + span / 2;
  const dx = STAGE.right - STAGE.left;
  const x = (index: number) => STAGE.left + (index - start + .5) * dx / rows.length;
  const y = (price: number) => STAGE.top + (high - price) * (STAGE.bottom - STAGE.top) / (high - low);
  const maxVol = Math.max(...rows.map((c) => c.volume), 1);
  const volume = (value: number) => STAGE.volumeBottom - value / maxVol * (STAGE.volumeBottom - STAGE.volumeTop);
  const path = (values: Array<number | null>) => values.slice(start).map((p, i) =>
    p == null ? "" : ((i === 0 || values[start + i - 1] == null) ? "M" : "L") +
      x(start + i).toFixed(2) + " " + y(p).toFixed(2)).join(" ");
  return {
    rows, start, x, y, volume, path,
    barWidth: Math.max(2.8, Math.min(12, dx / rows.length * .59)),
    axes: Array.from({ length: 6 }, (_, i) => high - (high - low) * i / 5),
  };
}
type Story = {
  id: string;
  label: string;
  title: string;
  explanation: string;
  side: "neutral" | "support" | "resistance";
  level: AutoChartLevel | null;
};

function ChartStage({
  result, selected, select, overlays, count, ru, waiting, focus, hide, structure, selectedLine, onSelectLine,
}: {
  result: AutoChartResult;
  selected: AutoChartLevel | null;
  select: (level: AutoChartLevel | null) => void;
  structure: ChartStructure;
  selectedLine: EvidenceTrendline | null;
  onSelectLine: (line: EvidenceTrendline | null) => void;
  overlays: Layer[];
  count: number;
  ru: boolean;
  waiting: boolean;
  focus: boolean;
  hide: () => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const g = useMemo(() => chartGeometry(result, count), [result, count]);
  const allLevels = [...result.supports, ...result.resistances];
  const hovered = hover == null ? null : result.rows[hover];
  const latest = result.rows.at(-1);
  const localPoints = useMemo(() => {
    if (!selected) return [];
    const pivots = selected.kind === "support" ? result.confirmedLows : result.confirmedHighs;
    const tolerance = Math.max((result.latestPrice ?? 0) * .003, (result.atr14 ?? 0) * .6);
    return pivots.filter((p) => p.time >= selected.firstTime && p.time <= selected.lastTime &&
      Math.abs(p.price - selected.price) <= tolerance);
  }, [selected, result]);

  function move(event: PointerEvent<SVGSVGElement>) {
    if (!g) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const at = (event.clientX - rect.left) / rect.width * 1440;
    if (at < STAGE.left || at > STAGE.right) { setHover(null); return; }
    const index = g.start + Math.floor((at - STAGE.left) / (STAGE.right - STAGE.left) * g.rows.length);
    setHover(Math.max(g.start, Math.min(result.rows.length - 1, index)));
  }

  return <div className={"v2-stage"+(focus?" v2-stage-focus":"")}>
    {!g && <div className="v2-empty" role="status"><Activity size={24}/>
      <strong>{waiting ? (ru?"Подключаем биржу":"Connecting market feed") :
        (ru?"Нет полной проверенной истории":"Verified history unavailable")}</strong>
      <span>{ru?"При недоступности данных VETO не показывает вымышленные котировки.":
        "No invented prices will be substituted for unavailable exchange data."}</span></div>}
    {g && <div className="v2-chart-scroll"><svg viewBox="0 0 1440 710" className="v2-chart-svg"
      onPointerMove={move} onPointerLeave={() => setHover(null)}
      aria-label={ru?"Свечной график и объяснимые уровни":"Candlestick chart and explainable price levels"}>
      <defs>
        <clipPath id="v2Clip"><rect x={STAGE.left} y={STAGE.top} width={STAGE.right - STAGE.left} height={STAGE.bottom - STAGE.top}/></clipPath>
      </defs>
      {g.axes.map((price, i) => <g key={i}>
        <line x1={STAGE.left} x2={STAGE.right} y1={g.y(price)} y2={g.y(price)} stroke="#f4f4f4" opacity=".065" strokeDasharray="3 9"/>
        <text x="1314" y={g.y(price)+4} fill="#737a82" fontSize="13" fontFamily="monospace">{fmt(price)}</text>
      </g>)}
      {Array.from({ length: 9 }, (_, i) => {
        const idx = g.start + Math.floor(i * (g.rows.length - 1) / 8);
        const candle = result.rows[idx];
        if (!candle) return null;
        return <g key={idx}>
          <line x1={g.x(idx)} x2={g.x(idx)} y1={STAGE.top} y2={STAGE.volumeBottom}
            stroke="#f4f4f4" opacity=".045"/>
          <text x={g.x(idx)} y="698" fontSize="11" textAnchor="middle" fill="#6d737a">
            {new Date(candle.openTime).toLocaleDateString(ru?"ru-RU":"en-US",{month:"short",day:"numeric",timeZone:"UTC"})}
          </text>
        </g>;
      })}
      <g clipPath="url(#v2Clip)">
        {overlays.includes("fibonacci") && result.fibonacci.filter((f)=>g.y(f.price)>=STAGE.top&&g.y(f.price)<=STAGE.bottom).map((f)=><g key={f.ratio}>
          <line x1={STAGE.left} x2={STAGE.right} y1={g.y(f.price)} y2={g.y(f.price)} stroke="#b1a6a1" strokeOpacity=".35" strokeDasharray="3 10"/>
          <text x="55" y={g.y(f.price)-5} fill="#8d8683" fontSize="11">FIB {(f.ratio*100).toFixed(1)}</text>
        </g>)}
        {overlays.includes("ema") && <g fill="none">
          <path d={g.path(result.ema20)} stroke="#c9c7c2" opacity=".75" strokeWidth="1.4"/>
          <path d={g.path(result.ema50)} stroke="#9f7e75" opacity=".75" strokeWidth="1.4"/>
        </g>}
        {g.rows.map((c, j) => {
          const i = g.start + j;
          const bodyTop = g.y(Math.max(c.open, c.close));
          const bodyBottom = g.y(Math.min(c.open, c.close));
          const up = c.close >= c.open;
          const color = up ? "#d6d7d8" : "#e36d5d";
          return <g key={c.openTime}>
            <line x1={g.x(i)} x2={g.x(i)} y1={g.y(c.high)} y2={g.y(c.low)} stroke={color} opacity=".82" strokeWidth="1.1"/>
            <rect x={g.x(i)-g.barWidth/2} y={bodyTop} width={g.barWidth}
              height={Math.max(2,bodyBottom-bodyTop)} fill={color} rx=".65"/>
          </g>;
        })}
        {overlays.includes("pivots") && [...result.confirmedHighs.slice(-25),...result.confirmedLows.slice(-25)]
          .filter((p)=>p.index>=g.start).map((p)=><circle key={p.time+":"+p.price}
            cx={g.x(p.index)} cy={g.y(p.price)} r="3" stroke="#d7a49b" fill="#101115" strokeWidth="1.3"/>)}
        {localPoints.filter((p)=>p.index>=g.start).map((p)=><g key={p.time+":"+p.price}>
          <circle cx={g.x(p.index)} cy={g.y(p.price)} r="12" stroke="#ff8a73" strokeOpacity=".75" fill="none" strokeWidth="1.4"/>
          <circle cx={g.x(p.index)} cy={g.y(p.price)} r="4" fill="#ffe1da"/>
        </g>)}
        {hover != null && hovered && <g pointerEvents="none">
          <line x1={g.x(hover)} x2={g.x(hover)} y1={STAGE.top} y2={STAGE.bottom} stroke="#ededee" opacity=".3" strokeDasharray="4 5"/>
          <circle cx={g.x(hover)} cy={g.y(hovered.close)} r="3" fill="#fff"/>
        </g>}
      </g>
      <g clipPath="url(#v2Clip)">
      {overlays.includes("trendlines") && structure.trendlines.map(line=>{
        const active=selectedLine?.id===line.id;
        const color=line.side==="support"?"#a5c9b7":"#fa8d79";
        const [a,b]=line.anchors;
        return <g key={line.id} className={"v7-trendline"+(active?" active":"")} role="button" tabIndex={0}
          aria-label={(ru?"Объяснить трендовую линию ":"Explain trendline ")+line.side}
          onClick={()=>onSelectLine(active?null:line)}
          onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();onSelectLine(active?null:line);}}}>
          <line x1={g.x(a.index)} y1={g.y(a.price)} x2={g.x(line.endIndex)} y2={g.y(line.endPrice)}
            stroke="transparent" strokeWidth="23"/>
          <line x1={g.x(a.index)} y1={g.y(a.price)} x2={g.x(line.endIndex)} y2={g.y(line.endPrice)}
            stroke={color} strokeWidth={active?2.3:1.45} strokeOpacity={active?1:.8}
            strokeDasharray={line.status==="BROKEN"?"5 5":undefined}/>
          {[a,b].map(p=><circle key={p.index} cx={g.x(p.index)} cy={g.y(p.price)}
            r={active?5:3} fill="#111317" stroke={color} strokeWidth="1.7"/>)}
        </g>;
      })}
      {overlays.includes("structure") && structure.events.slice(-5)
        .filter(event=>event.index>=g.start && event.index<result.rows.length)
        .map(event=>{
          const color=event.kind.endsWith("UP")?"#a5c9b7":"#f39b8d";
          const yy=g.y(event.close);
          return <g key={event.time+":"+event.kind} className="v7-structure-marker" pointerEvents="none">
            <circle cx={g.x(event.index)} cy={yy} r="5" fill="#0d0e12" stroke={color} strokeWidth="1.8"/>
            <text x={g.x(event.index)+7} y={yy-12} fontSize="11" fontWeight="700"
              fill={color}>{event.kind.startsWith("BOS")?"BOS":"SHIFT?"}</text>
          </g>;
        })}
      </g>
      {overlays.includes("levels") && allLevels.filter((level)=>g.y(level.price)>STAGE.top+13&&g.y(level.price)<STAGE.bottom-13).map((level)=>{
        const active=selected!=null&&levelId(selected)===levelId(level);
        const labelY=g.y(level.price), resistance=level.kind==="resistance";
        const color=HIGHLIGHT[level.kind];
        const label = resistance ? (ru?"СОПРОТИВЛЕНИЕ":"RESISTANCE"):(ru?"ПОДДЕРЖКА":"SUPPORT");
        return <g key={levelId(level)} role="button" tabIndex={0}
          aria-label={label+" "+fmt(level.price)} aria-pressed={active}
          className={"v2-level"+(active?" v2-active":"")}
          onClick={()=>select(active?null:level)}
          onKeyDown={(event)=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();select(active?null:level);}}}>
          <line x1={STAGE.left} x2={STAGE.right} y1={labelY} y2={labelY} stroke="transparent" strokeWidth="24"/>
          <line x1={STAGE.left} x2={STAGE.right} y1={labelY} y2={labelY}
            stroke={color} strokeWidth={active?2.1:1} strokeOpacity={active?1:.57}
            strokeDasharray={level.touches<2?"5 8":undefined}/>
          <rect x={resistance?1014:940} y={labelY-21} rx="7" width={resistance?263:228} height="42"
            fill={active?"#32211e":"#16191d"} stroke={color} strokeOpacity={active?".95":".5"}/>
          <circle cx={resistance?1032:958} cy={labelY} r="4" fill={color}/>
          <text x={resistance?1044:972} y={labelY+4} fontSize="11" fill={color} fontFamily="monospace">
            {label} · {fmt(level.price)}
          </text>
          <text x={resistance?1258:1150} y={labelY+4} fontSize="10" textAnchor="end" fill="#a9a9a9">↗</text>
        </g>;
      })}
      {latest && <g>
        <line x1={STAGE.left} x2={STAGE.right} y1={g.y(latest.close)} y2={g.y(latest.close)}
          stroke="#f2f2f2" strokeOpacity=".32" strokeDasharray="3 7"/>
        <rect x="1303" y={g.y(latest.close)-16} width="128" height="32" rx="5" fill="#f5f1ed"/>
        <text x="1367" y={g.y(latest.close)+5} textAnchor="middle" fontFamily="monospace" fontWeight="bold"
          fontSize="14" fill="#151313">{fmt(latest.close)}</text>
      </g>}
      <line x1={STAGE.left} x2={STAGE.right} y1="595" y2="595" stroke="#f7f7f7" strokeOpacity=".09"/>
      <text x={STAGE.left} y="607" fill="#7b7777" fontSize="10" letterSpacing="2.6">VOLUME / OBSERVED</text>
      {g.rows.map((c,j)=>{
        const up=c.close>=c.open;const index=g.start+j;
        return <rect key={c.openTime} x={g.x(index)-g.barWidth/2} y={g.volume(c.volume)}
          width={g.barWidth} height={STAGE.volumeBottom-g.volume(c.volume)}
          fill={up?"#797d80":"#bf6155"} opacity=".5"/>;
      })}
    </svg></div>}
    {hovered && g && <div className="v2-crosshair" role="status">
      <span>{when(hovered.closeTime,ru)}</span>
      <span>O {fmt(hovered.open)}</span><span>H {fmt(hovered.high)}</span>
      <span>L {fmt(hovered.low)}</span><span>C {fmt(hovered.close)}</span>
    </div>}
    {selectedLine && g && <section className="v2-inspector v7-line-inspector" aria-label={ru?"Причина трендовой линии":"Trendline evidence"}>
      <div className="v2-inspector-title">
        <span>{ru?"ПОЧЕМУ ЭТА ТРЕНДОВАЯ?":"WHY THIS TRENDLINE?"}</span>
        <button type="button" aria-label={ru?"Закрыть":"Close"} onClick={()=>onSelectLine(null)}><X size={16}/></button>
      </div>
      <strong>{selectedLine.side==="support"?(ru?"Линия опоры":"Pivot support"):(ru?"Линия сопротивления":"Pivot resistance")}</strong>
      <p>{ru?"Построена ровно через два подтверждённых swing-экстремума, а не произвольно. Продолжение линии — геометрическая проекция, не прогноз цены.":
        "Drawn through two confirmed swing pivots. Its extension is geometric, not a price forecast."}</p>
      <div className="v2-inspector-facts">
        <span>{ru?"Точка A":"Anchor A"}<b>{fmt(selectedLine.anchors[0].price)} · #{selectedLine.anchors[0].index}</b></span>
        <span>{ru?"Точка B":"Anchor B"}<b>{fmt(selectedLine.anchors[1].price)} · #{selectedLine.anchors[1].index}</b></span>
        <span>{ru?"Касаний":"Pivot touches"}<b>{selectedLine.touches}</b></span>
        <span>{ru?"Наклон за свечу":"Slope / bar"}<b>{fmt(selectedLine.slopePerBar)}</b></span>
        <span>{ru?"Состояние":"Status"}<b>{selectedLine.status==="ACTIVE"?(ru?"Действует":"Active"):(ru?"Нарушена":"Broken")}</b></span>
      </div>
      {selectedLine.status==="BROKEN"&&<small>{ru?"Нарушение подтверждено двумя закрытиями за линией с допуском ATR.":"Broken only after two closes beyond the ATR-adjusted line."}</small>}
    </section>}
    {selected && g && <section className="v2-inspector" aria-label={ru?"Причина уровня":"Level evidence"}>
      <div className="v2-inspector-title">
        <span>{selected.kind==="support"?(ru?"ПОЧЕМУ ЗДЕСЬ ПОДДЕРЖКА":"WHY THIS SUPPORT"):(ru?"ПОЧЕМУ ЗДЕСЬ СОПРОТИВЛЕНИЕ":"WHY THIS RESISTANCE")}</span>
        <button type="button" aria-label={ru?"Закрыть":"Close"} onClick={hide}><X size={16}/></button>
      </div>
      <strong>{fmt(selected.price)}</strong>
      <p>{ru?"Уровень вычислен из подтверждённых локальных экстремумов закрытых биржевых свечей.":
        "The level is computed from confirmed pivots on closed exchange candles."}</p>
      <div className="v2-inspector-facts">
        <span>{ru?"Точек: ":"Confirmed: "}<b>{selected.touches}</b></span>
        <span>{ru?"Первая: ":"First: "}<b>{when(selected.firstTime,ru)}</b></span>
        <span>{ru?"Последняя: ":"Last: "}<b>{when(selected.lastTime,ru)}</b></span>
      </div>
      {selected.touches<2&&<small>{ru?"Единственный экстремум: низкая доказательная сила.":
        "Single confirmed pivot: limited evidence."}</small>}
    </section>}
  </div>;
}

export function VetoChartsExperience() {
  const { locale }=useI18n();
  const ru=locale==="ru";
  const [symbol,setSymbol]=useState<SymbolName>("BTC");
  const [interval,setIntervalValue]=useState<AutoChartInterval>("4h");
  const [source,setSource]=useState<MarketSnapshot>(EMPTY);
  const [reload,setReload]=useState(0);
  const [replay,setReplay]=useState<number|null>(null);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [selectedLineId,setSelectedLineId]=useState<string|null>(null);
  const [layers,setLayers]=useState<Layer[]>(["levels"]);
  const [visibleBars,setVisibleBars]=useState(140);
  const [focus,setFocus]=useState(false);
  const [chatDrawerOpen,setChatDrawerOpen]=useState(false);
  const [panelNavigation,setPanelNavigation]=useState<{
    tab:"observations"|"structure"|"scenarios"|"ask"; nonce:number;
  }>({tab:"observations",nonce:0});
  const [dockTarget,setDockTarget]=useState<VetoDockTarget|null>("chart");
  const [copyStatus,setCopyStatus]=useState<"ready"|"copied"|"error">("ready");
  const requestKey=symbol+":"+interval;

  useEffect(()=>{
    let cancelled=false;
    const run=async()=>{
      try{
        const rows=await fetchCandles(symbol,interval,240);
        if(!cancelled)setSource({key:requestKey,pending:false,failed:false,rows,fetchedAt:Date.now()});
      }catch{
        if(!cancelled)setSource({key:requestKey,pending:false,failed:true,rows:[],fetchedAt:Date.now()});
      }
    };
    setSource({key:requestKey,pending:true,failed:false,rows:[],fetchedAt:0});
    void run();
    const timer=window.setInterval(()=>void run(),60_000);
    return ()=>{cancelled=true;window.clearInterval(timer);};
  },[requestKey,symbol,interval,reload]);

  const current=source.key===requestKey?source:EMPTY;
  const historical=useMemo(()=>buildChartReplayWindow(current.rows,replay,current.fetchedAt||Date.now()),
    [current.rows,current.fetchedAt,replay]);
  const result=useMemo(()=>analyzeAutoChart(historical.candles,interval,historical.asOf),
    [historical.candles,historical.asOf,interval]);
  const ready=!current.pending&&!current.failed&&result.status==="READY";
  const structure=useMemo(()=>analyzeChartStructure(result),[result]);
  const selectedLine=structure.trendlines.find(l=>l.id===selectedLineId)??null;
  const replaying=replay!=null;
  const levels=useMemo(()=>[...result.supports,...result.resistances].sort((a,b)=>
    Math.abs(a.price-(result.latestPrice??0))-Math.abs(b.price-(result.latestPrice??0))),[result]);
  const selected=levels.find((v)=>levelId(v)===selectedId)??null;
  const support=result.supports[0]??null;
  const resistance=result.resistances[0]??null;
  const direction=result.direction==="UP"?(ru?"Восходящий уклон":"Upward bias"):
    result.direction==="DOWN"?(ru?"Нисходящий уклон":"Downward bias"):
    (ru?"Нейтральный / диапазон":"Neutral / range");
  const freshness=current.pending?(ru?"Загрузка":"Loading"):
    current.failed?(ru?"Источник недоступен":"Source unavailable"):
    result.status==="INSUFFICIENT"?(ru?"Мало истории":"Insufficient history"):
    result.status==="STALE"?(ru?"Устаревшие свечи":"Stale candles"):
    replaying?(ru?"Исторический просмотр":"Point-in-time replay"):
    (ru?"Источник проверен":"Source verified");
  const change=result.lastChangePct;

  const stories:Story[]=ready?[
    {id:"regime",label:"01 / STRUCTURE",title:direction,
      explanation:result.direction==="UP"?(ru?"EMA 20 выше EMA 50; движение за 20 свечей положительное. Это описание наблюдаемой структуры, не прогноз.":
        "EMA 20 above EMA 50 with a positive 20-bar move. Observed structure, not a prediction."):
        result.direction==="DOWN"?(ru?"EMA 20 ниже EMA 50; движение за 20 свечей отрицательное. Это не торговый приказ.":
          "EMA 20 below EMA 50 with a negative 20-bar move. Not a trading instruction."):
          (ru?"Средние и движение цены не дают согласованного направленного подтверждения.":
            "Moving averages and recent price change do not establish directional agreement."),
      side:"neutral",level:null},
    ...(resistance?[{id:"resistance",label:"02 / PRICE STRUCTURE",
      title:(ru?"Сопротивление ":"Resistance ")+fmt(resistance.price),
      explanation:(ru?"Найдены локальные максимумы, подтверждённые последующими закрытыми свечами. Точек: ":
        "Confirmed local highs from observed closed bars. Pivot count: ")+resistance.touches+".",
      side:"resistance" as const,level:resistance}]:[]),
    ...(support?[{id:"support",label:"03 / PRICE STRUCTURE",
      title:(ru?"Поддержка ":"Support ")+fmt(support.price),
      explanation:(ru?"Найдены подтверждённые локальные минимумы. Точек: ":"Confirmed local lows. Pivot count: ")+support.touches+".",
      side:"support" as const,level:support}]:[]),
    {id:"context",label:"04 / MARKET CONTEXT",title:ru?"Волатильность и импульс":"Volatility & momentum",
      explanation:"ATR 14: "+fmt(result.atr14)+" · RSI 14: "+fmt(result.rsi14)+
        (ru?". Индикаторы не дают объективной вероятности прибыльной сделки.":". No calibrated probability of profit is implied."),
      side:"neutral",level:null},
  ]:[];
  const chooseSymbol=(newSymbol:SymbolName)=>{setSymbol(newSymbol);setReplay(null);setSelectedId(null);setSelectedLineId(null);};
  const chooseInterval=(newInterval:AutoChartInterval)=>{setIntervalValue(newInterval);setReplay(null);setSelectedId(null);setSelectedLineId(null);};
  const scrollChart=()=>{
    if(typeof window!=="undefined")window.requestAnimationFrame(()=>
      document.querySelector(".v2-plot-column")?.scrollIntoView({block:"start",behavior:"smooth"})
    );
    setDockTarget("chart");
  };
  const navigateMobile=(destination:VetoDockTarget)=>{
    setDockTarget(destination);
    if(destination==="chart"){setChatDrawerOpen(false);scrollChart();return;}
    if(destination==="ask"){setChatDrawerOpen(true);return;}
    setChatDrawerOpen(false);
    setPanelNavigation(current=>({tab:destination,nonce:current.nonce+1}));
    if(typeof window!=="undefined")window.requestAnimationFrame(()=>
      document.querySelector("#veto-charts-intelligence-panel")?.scrollIntoView({block:"start",behavior:"smooth"})
    );
  };
  const chooseStory=(story:Story)=>setSelectedId(story.level?levelId(story.level):null);
  const exportPayload=()=>({
    schema:"veto-charts-observed-research-v2",venue:"Hyperliquid",symbol,interval,
    analysis_mode:replaying?"POINT_IN_TIME_REPLAY":"RECENT_OBSERVATION",
    observed_at:new Date(historical.asOf).toISOString(),
    last_closed_bar:result.lastCloseTime?new Date(result.lastCloseTime).toISOString():null,
    captured_at:new Date().toISOString(),status:result.status,not_trading_advice:true,
    ema_direction:result.direction,rsi14:result.rsi14,atr14:result.atr14,
    supports:result.supports,resistances:result.resistances,fibonacci:result.fibonacci,
    structure,
    candles:result.rows,disclaimer:"Exported from client. Not an immutable server-signed prediction ledger.",
  });
  function download(){
    if(!ready)return;
    const blob=new Blob([JSON.stringify(exportPayload(),null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob);const link=document.createElement("a");
    link.href=url;link.download="veto-"+symbol.toLowerCase()+"-"+interval+"-evidence.json";
    document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),200);
  }
  async function copy(){
    if(!ready)return;
    try{await navigator.clipboard.writeText(JSON.stringify(exportPayload(),null,2));setCopyStatus("copied");}
    catch{setCopyStatus("error");}
  }
  const replayMax=Math.max(0,current.rows.filter((bar)=>bar.closeTime<=current.fetchedAt).length-1);
  const canReplay=replayMax>=64&&!current.failed&&!current.pending;
  const toggleReplay=()=>{
    setSelectedId(null);
    setSelectedLineId(null);
    setReplay(replay===null?Math.max(60,Math.floor(replayMax*.75)):null);
  };
  const stepReplay=(delta:number)=>{setSelectedId(null);setSelectedLineId(null);setReplay(p=>Math.max(59,Math.min(replayMax,(p??replayMax)+delta)));};

  return <div className={"v2-app"+(focus?" v2-focus":"")}>
    <header className="v2-header">
      <Link to="/veto-charts" className="v2-logo">
        <img src="/veto-mark.svg" width="36" height="36" alt="" />
        <span>VETO<em>CHARTS</em></span>
      </Link>
      <div className="v2-header-center"><span className="v2-header-index">01 / MARKET INTELLIGENCE</span>
        <span className="v2-header-separator"/><span className="v2-header-edition">EVIDENCE WORKSPACE</span></div>
      <nav className="v2-header-actions">
        <Link to="/pricing" className="v2-text-link">{ru?"Планы VETO":"VETO plans"}</Link>
        <Link to="/auth" search={{next:"/veto-charts"}} className="v2-signin">{ru?"Войти / Регистрация":"Sign in / Register"} <ArrowUpRight size={15}/></Link>
      </nav>
    </header>
    <main className="v2-main">
      <section className="v2-toolbar">
        <div className="v2-market-identity">
          <div className="v2-kicker">{ru?"ИНСТРУМЕНТ / РЫНОК":"ASSET / MARKET"}<span className="v2-kicker-dash">—</span>HYPERLIQUID</div>
          <div className="v2-market-controls">
            <div className="v2-tickers" role="group" aria-label={ru?"Актив":"Asset"}>
              {SYMBOLS.map(s=><button key={s} type="button" aria-pressed={symbol===s} className={symbol===s?"active":""}
                onClick={()=>chooseSymbol(s)}>{s}</button>)}
            </div>
            <div className="v2-price">{fmt(result.latestPrice)}
              {ready&&change!=null&&<span className={change>=0?"up":"down"}>
                {change>=0?<ArrowUpRight size={15}/>:<ArrowDownRight size={15}/>}
                {Math.abs(change).toFixed(2)}%
              </span>}</div>
          </div>
        </div>
        <div className="v2-toolbar-right">
          <div className="v2-timeframes" role="group" aria-label={ru?"Интервал":"Interval"}>
            {INTERVALS.map(tf=><button type="button" key={tf} aria-pressed={interval===tf}
              onClick={()=>chooseInterval(tf)}>{tf.toUpperCase()}</button>)}
          </div>
          <button className="v2-tool" type="button" onClick={()=>setReload(n=>n+1)}
            title={ru?"Обновить":"Refresh"} aria-label={ru?"Обновить":"Refresh"}><RefreshCw size={17}/></button>
          <button className="v2-tool" type="button" onClick={()=>setFocus(v=>!v)}
            title={ru?"Развернуть":"Focus"} aria-label={ru?"Развернуть":"Focus"}>{focus?<X size={17}/>:<Maximize2 size={17}/>}</button>
        </div>
      </section>
      <div className="v2-statebar">
        <div className="v2-state-primary"><span className={"v2-indicator"+(ready?" verified":"")}/>
          <b>{freshness}</b><span className="v2-state-divider">/</span>
          {replaying?<span>{ru?"Срез на ":"As of "}{when(result.lastCloseTime,ru)}</span>:
            <span>{ru?"Последняя закрытая свеча: ":"Last closed bar: "}{when(result.lastCloseTime,ru)}</span>}</div>
        {ready&&<div className="v2-state-market">{direction} <span>/</span> RSI {fmt(result.rsi14)} <span>/</span> ATR {fmt(result.atr14)}</div>}
      </div>

      {!focus&&<VetoChartsVerdictStrip ru={ru} result={result} structure={structure}
        ready={ready} replaying={replaying} symbol={symbol} interval={interval}
        onInspect={()=>{
          navigateMobile("observations");
        }}/>}
      <section className="v2-product" aria-label="VETO market analysis">
        <div className="v2-plot-column">
          <div className="v2-plot-head">
            <div><span>VETO / STRUCTURE ANALYSIS</span>
              <h1>{ru?"Структура рынка":"Market structure"}</h1></div>
            <div className="v2-plot-head-right">
              <span className="v2-source-kind">CLOSED OHLCV · READ ONLY</span>
              <button type="button" className="v3-ask-chart" onClick={()=>{setFocus(false);navigateMobile("ask");}}>
                ✦ {ru?"Спросить VETO":"Ask VETO"}
              </button>
              <div className="v2-zoom" role="group" aria-label={ru?"Масштаб":"Chart zoom"}>
                {[90,140,240].map(count=><button type="button" key={count} aria-pressed={visibleBars===count}
                  onClick={()=>setVisibleBars(count)}>{count}</button>)}
              </div>
            </div>
          </div>
          <div className="v2-layerbar">
            <span>{ru?"НА СЛОЯХ":"OVERLAYS"}</span>
            {(["levels","ema","fibonacci","pivots","trendlines","structure"] as Layer[]).map(layer=><button type="button" key={layer}
              aria-pressed={layers.includes(layer)} onClick={()=>setLayers(cur=>
                cur.includes(layer)?cur.filter(v=>v!==layer):[...cur,layer])}>
              {layers.includes(layer)&&<Check size={11}/>}
              {layer==="levels"?(ru?"Уровни":"Levels"):layer==="pivots"?(ru?"Экстремумы":"Pivots"):layer==="fibonacci"?"Fibonacci":layer==="trendlines"?(ru?"Трендовые":"Trendlines"):layer==="structure"?"BOS / Shift":"EMA 20/50"}
            </button>)}
          </div>
          <ChartStage result={result} selected={selected} structure={structure} selectedLine={selectedLine}
            onSelectLine={(line)=>{setSelectedLineId(line?.id??null);if(line)setSelectedId(null);}}
            select={(level)=>{setSelectedId(level?levelId(level):null);if(level)setSelectedLineId(null);}}
            hide={()=>setSelectedId(null)} overlays={layers} count={visibleBars} ru={ru}
            waiting={current.pending} focus={focus}/>
          <div className="v2-travel">
            <div className="v2-travel-description"><Clock3 size={15}/>
              <div><strong>TIME MACHINE</strong><span>{ru?"Просматривай рынок только с доступными на тот момент свечами.":
                "Inspect only candles available at the chosen historical moment."}</span></div></div>
            <div className="v2-travel-controls">
              <button type="button" className={"v2-replay-button"+(replaying?" active":"")}
                onClick={toggleReplay} disabled={!canReplay}>{replaying?<><Play size={14}/>{ru?"К текущим":"Return to present"}</>:
                  <><SkipBack size={14}/>{ru?"В прошлое":"Replay past"}</>}</button>
              {replaying&&<div className="v2-replay-range">
                <button type="button" onClick={()=>stepReplay(-1)} aria-label={ru?"Шаг назад":"Step back"}><SkipBack size={13}/></button>
                <input type="range" aria-label={ru?"Исторический курсор":"Historical cursor"}
                  min="59" max={replayMax} value={Math.min(replay??replayMax,replayMax)}
                  onChange={e=>{setReplay(Number(e.target.value));setSelectedId(null);}}/>
                <button type="button" onClick={()=>stepReplay(1)} aria-label={ru?"Шаг вперёд":"Step forward"}><SkipForward size={13}/></button>
              </div>}
            </div>
          </div>
        </div>
        {chatDrawerOpen&&<button className="v3-mobile-mask" type="button" aria-label={ru?"Закрыть чат":"Close assistant"}
          onClick={()=>{setChatDrawerOpen(false);setDockTarget(null);}}/>}
        {!focus&&<VetoChartsIntelligencePanel
          ru={ru} result={result} symbol={symbol} interval={interval} ready={ready}
          selectedId={selectedId} stories={stories} structure={structure} selectedLineId={selectedLineId} navigationRequest={panelNavigation}
          onSelectTrendline={(line)=>{setLayers(cur=>cur.includes("trendlines")?cur:[...cur,"trendlines"]);setSelectedLineId(line.id);setSelectedId(null);if(typeof window!=="undefined" && window.matchMedia("(max-width:820px)").matches)scrollChart();}}
          onShowStructure={()=>{setLayers(cur=>cur.includes("structure")?cur:[...cur,"structure"]);if(typeof window!=="undefined"&&window.matchMedia("(max-width:820px)").matches)scrollChart();}}
          replaying={replaying} drawerOpen={chatDrawerOpen}
          onClose={()=>{setChatDrawerOpen(false);setDockTarget(null);}}
          onTabChange={(next)=>{
            if(next==="observations"||next==="structure"||next==="scenarios"||next==="ask")setDockTarget(next);
            else setDockTarget(null);
          }}
          onNavigateSymbol={(next)=>{
            chooseSymbol(next);
            scrollChart();
          }}
          onSelectLevel={(level)=>{setSelectedId(level?levelId(level):null);if(level){setSelectedLineId(null);if(typeof window!=="undefined"&&window.matchMedia("(max-width:820px)").matches)scrollChart();}}}
          onAction={(action)=>{
            if(action==="highlight_support") {
              setLayers(current=>current.includes("levels")?current:[...current,"levels"]);
              setSelectedId(support?levelId(support):null);
            } else if(action==="highlight_resistance") {
              setLayers(current=>current.includes("levels")?current:[...current,"levels"]);
              setSelectedId(resistance?levelId(resistance):null);
            } else if(action==="show_fibonacci") {
              setLayers(current=>current.includes("fibonacci")?current:[...current,"fibonacci"]);
            } else if(action==="start_replay" && canReplay) {
              setSelectedId(null);
              setReplay(current=>current===null?Math.max(60,Math.floor(replayMax*.75)):current);
            }
          }}
        />}
      </section>
      <details className="v9-audit">
        <summary><span>DATA INTEGRITY</span><strong>{ru?"Источник, методология и экспорт":"Data quality, methodology & export"}</strong><em>{ru?"РАСКРЫТЬ ＋":"EXPAND +"}</em></summary>
      <section className="v2-foot-panels">
        <div className="v2-foot-stat"><span>01 / EVIDENCE</span><strong>{ready?result.rows.length:"—"}</strong>
          <small>{ru?"Проверенных закрытых свечей":"Closed, validated candles"}</small></div>
        <div className="v2-foot-stat"><span>02 / PIVOT LEVELS</span><strong>{ready?result.supports.length+result.resistances.length:"—"}</strong>
          <small>{ru?"Алгоритмических уровней":"Computed price levels"}</small></div>
        <div className="v2-foot-stat"><span>03 / DATA AGE</span><strong>{ready&&result.lastCloseTime?interval.toUpperCase():"—"}</strong>
          <small>{replaying?(ru?"Исторический режим":"Historical mode"):
            (ru?"Последний выбранный период":"Selected candle interval")}</small></div>
        <div className="v2-foot-export"><span>04 / AUDIT TRACE</span>
          <div><button type="button" disabled={!ready} onClick={copy}><Copy size={15}/>{copyStatus==="copied"?(ru?"Скопировано":"Copied"):copyStatus==="error"?(ru?"Ошибка":"Failed"):(ru?"Копировать":"Copy")}</button>
            <button type="button" disabled={!ready} onClick={download}><Download size={15}/> JSON</button></div>
          <small>{ru?"Экспорт исходных данных и расчётов. Пока без серверной подписи.":"Raw data + derived analysis; not a server-signed receipt."}</small>
        </div>
      </section>
      </details>
      <footer className="v2-footer"><span><LockKeyhole size={13}/> VETO CHARTS · RESEARCH PREVIEW</span>
        <span>{ru?"Работа с реальными данными при доступном источнике. Подписка Charts не запущена. Результаты не гарантируют доход.":
          "Real source data when available. Charts subscription not launched. No performance claims."}</span></footer>
    </main>
    {!focus&&<VetoChartsMobileDock ru={ru} active={dockTarget} onNavigate={navigateMobile}/>}
  </div>;
}
