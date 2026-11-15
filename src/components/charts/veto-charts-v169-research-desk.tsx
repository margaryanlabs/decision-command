/**
 * Optional, demand-fetched read-only research desk for consumer Charts.
 * Never auto-polls external providers, starts Paper, creates orders, or
 * interprets a READ-ONLY research candidate as evidence of profitability.
 */
import {lazy,Suspense,useEffect,useMemo,useState} from "react";
import {ChevronDown,RefreshCw,ShieldAlert} from "lucide-react";
import {fetchCandles} from "@/data/market/market-intelligence";
import type {VetoMarket} from "@/domain/veto-market-catalog";
import {makeV169ResearchInput,researchV169Identity,type V169InputReceipt} from "@/domain/veto-charts-v169-research-source";
import {evaluateV168Strategy} from "@/domain/veto-charts-v168-strategy-research";
import {createV170ResearchReceipt,type V170ResearchReceipt} from "@/domain/veto-charts-v170-research-evidence";
import {VetoChartsV168StrategyResearch} from "./veto-charts-v168-strategy-research";
import "./veto-charts-v169-research-desk.css";

type LoadState={
  status:"IDLE"|"LOADING"|"READY"|"WITHHELD"|"ERROR";
  receipt:V169InputReceipt|null;
  error:string|null;
  fetchedAt:number|null;
  receipts:readonly V170ResearchReceipt[];
};
const initial:LoadState={status:"IDLE",receipt:null,error:null,fetchedAt:null,receipts:[]};
// Only loaded when the user opens a research panel for native BTC/ETH.
const VetoV172ServerCrosscheck=lazy(()=>
  import("./veto-charts-v172-server-crosscheck").then(m=>({default:m.VetoChartsV172ServerCrosscheck})));

// V174 stays behind the existing collapsed research disclosure.
const VetoV174OutcomeDesk=lazy(()=>
  import("./veto-charts-v174-outcome-desk").then(m=>({default:m.VetoChartsV174OutcomeDesk})));

const MAX_VISIBLE_AGE=120_000;
const showStatus=(state:LoadState,stale:boolean,ru:boolean)=>{
  if(stale)return ru?"Срез устарел. Обновите вручную.":"Snapshot expired. Refresh manually.";
  if(state.status==="ERROR")return ru?"Источник недоступен. Сигналы скрыты.":"Source unavailable. Signals withheld.";
  if(state.status==="LOADING")return ru?"Проверяем реальные закрытые свечи…":"Checking source closed bars…";
  if(state.status==="WITHHELD")return ru?
    "Недостаточно подтверждённых данных двух таймфреймов.":"Not enough verified multi-timeframe observations.";
  return ru?"Загрузка только по запросу. Никаких ордеров.":"On-demand only. No order execution.";
};

export function VetoChartsV169ResearchDesk({symbol,market,ru,replaying,historicalViewport}:{
  symbol:string;market:VetoMarket|null;ru:boolean;replaying:boolean;
  historicalViewport:boolean;
}){
  const [expanded,setExpanded]=useState(false);
  // Research Workspace deep-link opens the existing verified analysis, not a second tool.
  useEffect(()=>{
    if(typeof window==="undefined"||
      new URLSearchParams(window.location.search).get("research")!=="proof")return;
    setExpanded(true);
    const parent=document.querySelector<HTMLDetailsElement>('[data-v137-secondary-research]');
    if(parent)parent.open=true;
    const frame=window.requestAnimationFrame(()=>
      document.querySelector<HTMLElement>('[data-v169-research-desk]')
        ?.scrollIntoView({behavior:"smooth",block:"start"}));
    return ()=>window.cancelAnimationFrame(frame);
  },[]);
  const [refreshKey,setRefreshKey]=useState(0);
  const [clock,setClock]=useState(0);
  const [state,setState]=useState<LoadState>(initial);
  const eligible=!replaying&&!historicalViewport&&!!researchV169Identity(symbol,market);
  useEffect(()=>{
    if(!expanded)return;
    const tick=()=>setClock(Date.now());
    const timer=window.setInterval(tick,30_000);
    document.addEventListener("visibilitychange",tick);
    window.addEventListener("focus",tick);
    return ()=>{window.clearInterval(timer);
      document.removeEventListener("visibilitychange",tick);
      window.removeEventListener("focus",tick);};
  },[expanded]);
  useEffect(()=>{
    if(!expanded || replaying || historicalViewport || !market || !researchV169Identity(symbol,market)){
      setState(initial);
      return;
    }
    const controller=new AbortController();
    let active=true;
    const timeout=window.setTimeout(()=>controller.abort(),12_000);
    setState({status:"LOADING",receipt:null,error:null,fetchedAt:null,receipts:[]});
    const fetchOne=async(interval:"1d"|"4h",limit:number)=>{
      const rows=await fetchCandles(symbol,interval,limit,controller.signal);
      return {rows,fetchedAt:Date.now()};
    };
    void Promise.all([fetchOne("1d",240),fetchOne("4h",96)]).then(async ([daily,fourHour])=>{
      if(!active||controller.signal.aborted)return;
      const asOf=Date.now();
      const receipt=makeV169ResearchInput({
        selectedCoin:symbol,verifiedMarket:market,
        dailyRows:daily.rows,fourHourRows:fourHour.rows,
        dailyFetchedAt:daily.fetchedAt,fourHourFetchedAt:fourHour.fetchedAt,asOf,
      });
      // SHA-256 packets are built only from this complete, source-scoped
      // observation; rejected sources never create a Decision ID.
      const checked=receipt.status==="READY"&&receipt.input
        ?await Promise.all((["ADAPTIVE_TREND","CONFIRMED_BREAKOUT"] as const)
          .map(protocol=>createV170ResearchReceipt(receipt.input!,protocol))):[];
      if(!active||controller.signal.aborted)return;
      const receipts=checked.filter((packet):packet is V170ResearchReceipt=>packet!==null);
      setState({status:receipt.status,receipt,error:null,fetchedAt:asOf,receipts});
      setClock(Date.now());
    }).catch(()=>{
      if(!active)return;
      setState({
        status:"ERROR",receipt:null,
        error:controller.signal.aborted?"TIMEOUT_OR_ABORT":"SOURCE_UNAVAILABLE",
        fetchedAt:null,receipts:[],
      });
    }).finally(()=>window.clearTimeout(timeout));
    return ()=>{active=false;controller.abort();window.clearTimeout(timeout);};
  // Key on stable verified market identity, not a newly allocated catalog
  // object; re-renders/cached catalog refreshes must never auto-poll.
  },[expanded,refreshKey,symbol,market?.coin,market?.venue,market?.kind,
    market?.base,market?.quote,market?.binanceSymbol,market?.binanceMarket,
    market?.dex,market?.assetClass,replaying,historicalViewport]);
  const stale=state.fetchedAt!==null &&
    (clock-state.fetchedAt>MAX_VISIBLE_AGE||clock<state.fetchedAt);
  const results=useMemo(()=>{
    if(!eligible||stale||state.status!=="READY"||!state.receipt?.input)return [];
    const input=state.receipt.input;
    return [evaluateV168Strategy(input,"ADAPTIVE_TREND"),
      evaluateV168Strategy(input,"CONFIRMED_BREAKOUT")];
  },[eligible,stale,state]);
  return <section className="v169-research-desk" data-v169-research-desk>
    <button type="button" className="v169-research-toggle"
      aria-expanded={expanded} aria-controls="v169-research-panel"
      onClick={()=>setExpanded(value=>!value)}>
      <span className="v169-research-mark">VETO <i>/</i> {ru?"ПРОВЕРКА СТРАТЕГИЙ":"STRATEGY PROOF"}</span>
      <span className="v169-toggle-right">
        <span>{ru?"Исследование 1D + 4H":"Research 1D + 4H"}</span>
        <ChevronDown size={15} aria-hidden="true"/>
      </span>
    </button>
    {expanded&&<div className="v169-research-body" id="v169-research-panel">
      <p className="v169-research-explainer">
        {ru?"Что действительно подтверждено закрытыми свечами, а где стратегия советует ждать. Это проверка гипотез, не торговый сигнал.":
          "What closed bars confirm, and why a strategy may recommend waiting. Research only, not a trading signal."}
      </p>
      {!eligible?<p role="status" className="v169-blocked"><ShieldAlert size={15}/>
        {replaying?(ru?"Replay: текущие исследовательские сигналы скрыты.":"Replay: current research signals withheld."):
          historicalViewport?(ru?"Просмотр исторического участка: текущий исследовательский срез скрыт. Вернитесь к последним свечам.":"Historical viewport: current research withheld. Return to latest bars."):
          (ru?"Поддерживаются только проверенные native BTC/ETH perpetual и Binance BTC/ETH USDT spot/perpetual.":"Only verified native BTC/ETH perpetual and Binance BTC/ETH USDT spot/perpetual supported.")}
      </p>:<>
        <div className="v169-actions">
          <span className="v169-source-identity">{symbol} · {market?.venue??(ru?"Рынок":"Market")} · 1D / 4H</span>
          <button type="button" disabled={state.status==="LOADING"}
            onClick={()=>setRefreshKey(key=>key+1)}>
            <RefreshCw size={14} aria-hidden="true"/>
            {ru?"Обновить с источника":"Refresh from source"}
          </button>
        </div>
        {state.status!=="READY"||stale?
          <p role="status" className="v169-blocked"><ShieldAlert size={15}/>
            {showStatus(state,stale,ru)}
            {/* Internal provider codes belong in optional diagnostics, not customer-facing copy. */}
          </p>:
          <>
            <div className="v188-research-verdict" role="status" data-v188-research-verdict>
              <span>{ru?"РЕЗУЛЬТАТ ПРОВЕРКИ":"RESEARCH READOUT"}</span>
              <strong>{results.some(r=>r.status==="RESEARCH_CANDIDATE")
                ?(ru?"Есть гипотеза для дальнейшей проверки":"Research candidate identified")
                :results.every(r=>r.status==="WITHHELD")
                  ?(ru?"Недостаточно подтверждённых данных":"Insufficient verified evidence")
                  :(ru?"Сейчас ни одна стратегия не подтвердила вход":"No strategy confirms an entry")}</strong>
              <p>{ru?"Два подхода проверены по одним и тем же закрытым свечам. Ни один результат не открывает сделку автоматически.":
                  "Two methods reviewed on the same closed-bar evidence. No outcome authorizes an order."}</p>
            </div>
            <VetoChartsV168StrategyResearch results={results} ru={ru} receipts={state.receipts}/>
          </>}
        <details className="v188-research-advanced" data-v188-research-advanced>
          <summary>{ru?"Дополнительная проверка, история и технические доказательства":
              "Additional verification, history and technical evidence"}
            <ChevronDown size={16} aria-hidden="true"/></summary>
          <div className="v188-research-advanced-body">
        {state.receipt?.status==="READY"&&!stale&&
          market?.venue==="Hyperliquid"&&(symbol==="BTC"||symbol==="ETH")&&
          <Suspense fallback={null}>
            <VetoV172ServerCrosscheck key={symbol}
              instrumentId={"HYPERLIQUID:PERP:"+symbol} ru={ru}/>
          </Suspense>}
        {state.receipt?.status==="READY"&&!stale&&<p className="v169-source-footnote">
          {ru?"Структурно проверенный срез; не независимая биржевая аттестация. Закрытых свечей":
            "Structurally validated; not independent exchange attestation. Closed bars"}:
          {" "}1D {state.receipt.dailyCount} / 4H {state.receipt.fourHourCount}.
          {" "}{ru?"Сверка":"Readout"}:
          {" "}{new Date(state.fetchedAt!).toISOString().slice(0,19).replace("T"," ")} UTC.
        </p>}
        <Suspense fallback={null}>
          <VetoV174OutcomeDesk key={symbol} symbol={symbol}
            market={market} ru={ru}/>
        </Suspense>
          </div>
        </details>
      </>}
    </div>}
  </section>;
}
