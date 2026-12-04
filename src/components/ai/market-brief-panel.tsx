import {parseReasoning} from "@/domain/veto-ai-reasoning";
import {parseBook,parseArchive,type Archive,type Kind} from "@/domain/veto-ai-hypothesis";
import {parseCrossMarket} from "@/domain/veto-ai-cross-market";
import {microstructureRows} from "@/domain/veto-ai-microstructure";
import {lazy,Suspense,useEffect,useRef,useState} from "react";
const HypothesisWatchBridge=lazy(()=>import("./hypothesis-watch-bridge").then(m=>({default:m.HypothesisWatchBridge})));
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";

type SymbolId="BTCUSDT"|"ETHUSDT"|"SOLUSDT";
type Brief={
  facts:{close:number;return_1h_pct:number;return_24h_pct:number;last_complete_4h_return_pct:number;
    realized_hourly_log_volatility_24h_pct:number;range_low_24h:number;range_high_24h:number};
  timeframe_alignment:"ALIGNED"|"CONFLICT";
  hypothesis:{direction:"UP"|"DOWN"|"FLAT"};
  global_context?:unknown;
  challenge_assessment?:unknown;
  market_regime?:unknown;
  microstructure_context?:unknown;
  cross_market_context?:unknown;
  hypothesis_book?:unknown;
  financial_reasoning?:unknown;
  evidence:{id:string;observation_time_ms:number;ingestion_time_ms:number;freshness_ms:number;bar_count:number};
};
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
export function parseBrief(input:unknown,symbol:SymbolId):Brief|null {
  const b=obj(input),c=obj(b?.["context"]),f=obj(b?.["facts"]),e=obj(b?.["evidence"]),h=obj(b?.["hypothesis"]);
  if(!b||!c||!f||!e||!h||b["kind"]!=="VETO_MARKET_BRIEF"||b["version"]!=="market-brief-v1"||
    b["mode"]!=="RULE_BASED"||b["decision"]!=="WAIT"||c["instrument"]!==symbol||c["venue"]!=="binance_us"||
    c["market_type"]!=="spot"||c["timeframe"]!=="1h"||c["quote"]!=="USDT"||
    !["ALIGNED","CONFLICT"].includes(String(b["timeframe_alignment"]))||
    !["UP","DOWN","FLAT"].includes(String(h["direction"]))||h["status"]!=="UNPROVEN"||
    e["instrument"]!==symbol||e["venue"]!=="binance_us"||e["market_type"]!=="spot"||e["timeframe"]!=="1h"||
    e["source"]!=="binance_us_spot_klines"||e["quality"]!=="VALIDATED_CLOSED_CONTIGUOUS"||
    typeof e["id"]!=="string"||!/^[a-f0-9]{64}$/.test(e["id"])||
    !finite(e["observation_time_ms"])||!finite(e["ingestion_time_ms"])||!finite(e["freshness_ms"])||
    !Number.isSafeInteger(e["observation_time_ms"])||e["observation_time_ms"]%3600000!==0||
    !Number.isSafeInteger(e["ingestion_time_ms"])||!Number.isSafeInteger(e["freshness_ms"])||
    e["quote"]!=="USDT"||
    e["observation_time_ms"]<1e12||e["ingestion_time_ms"]> Date.now()+60000||
    e["freshness_ms"]!==e["ingestion_time_ms"]-e["observation_time_ms"]||e["freshness_ms"]<0||e["freshness_ms"]>=7200000||
    Date.now()-e["observation_time_ms"]>=7200000||
    !finite(e["bar_count"])||!Number.isInteger(e["bar_count"])||e["bar_count"]<64||e["bar_count"]>100||
    !["close","return_1h_pct","return_24h_pct","last_complete_4h_return_pct",
      "realized_hourly_log_volatility_24h_pct","range_low_24h","range_high_24h"].every(k=>finite(f[k]))||
    (f["close"] as number)<=0||(f["range_low_24h"] as number)<=0||
    (f["range_low_24h"] as number)>(f["close"] as number)||(f["range_high_24h"] as number)<(f["close"] as number)||
    (f["realized_hourly_log_volatility_24h_pct"] as number)<0)return null;
  return input as Brief;
}

function Microstructure({input,symbol,ru,now}:{input:unknown;symbol:SymbolId;ru:boolean;now:number}){
  const rows=microstructureRows(input,symbol,now);
  const n=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:8}).format(v);
  const label=(s:string)=>s==="depth"?(ru?"Спот · Спред":"Spot · Spread"):s==="open_interest"?(ru?"Фьючерсы · OI (ед. источника)":"Futures · OI (provider units)"):(ru?"Фьючерсы · Состоявшийся funding":"Futures · Settled funding");
  return <section aria-label={ru?"Микроструктура":"Microstructure"}>
    <h3>{ru?"Микроструктура":"Microstructure"}</h3>
    {rows.length===0?<p className="synapse-scope">{ru?"Актуальные проверенные снимки недоступны.":"Current verified snapshots unavailable."}</p>:
      <dl className="synapse-brief-metrics">{rows.map(r=><div key={r.id}><dt>{label(r.source)}</dt><dd>{n(r.value)}{r.source==="depth"?" bps":r.source==="funding"?"%":""}</dd>
        <p className="synapse-scope">{ru?"Источник / запрос:":"Source / request:"} {new Date(r.origin).toISOString()}</p>
        <p className="synapse-scope">{ru?"Получено:":"Captured:"} {new Date(r.captured).toISOString()}</p>
        {r.bands.length>0&&<details><summary>{ru?"Наблюдаемая глубина стакана":"Observed book depth"}</summary>
          {r.bands.map(b=><div key={b.bps}><p>±{b.bps} bps · {b.covered?(ru?"Границы достигнуты":"Boundaries reached"):(ru?"Неполное покрытие":"Partial coverage")}</p>
            <p>Bid: {n(Number(b.bid))} USDT · Ask: {n(Number(b.ask))} USDT</p>
            <p>{ru?"Дисбаланс":"Imbalance"}: {b.imbalance===null?"—":n(b.imbalance*100)+"%"}</p></div>)}
          <p className="synapse-scope">{ru?"Только наблюдаемые уровни, не полная ликвидность рынка.":"Observed levels only, not total market liquidity."}</p>
        </details>}
        {r.source==="depth"&&<details><summary>{ru?"Ликвидность · условное исполнение":"Liquidity · hypothetical fills"}</summary>
          {r.liquidity.length===0?<p className="synapse-scope">{ru?"Проверенный расчёт недоступен.":"Validated estimate unavailable."}</p>:<div>
            {(["BUY","SELL"] as const).map(side=><section key={side} aria-label={side==="BUY"?(ru?"Покупка":"Buy"):(ru?"Продажа":"Sell")}>
              <h4>{side==="BUY"?(ru?"Покупка · расход USDT":"Buy · USDT spent"):(ru?"Продажа · выручка USDT":"Sell · USDT proceeds")}</h4>
              {r.liquidity.filter(l=>l.side===side).map(l=><div key={l.target}>
                <p>{n(l.target)} USDT · {l.complete?(ru?"Покрыто снимком":"Covered by snapshot"):(ru?"Недостаточная глубина":"Insufficient observed depth")}</p>
                <p>{ru?"Наблюдаемый объём":"Observed notional"}: {n(l.observed)} USDT</p>
                {l.complete&&l.average!==null&&l.deviation!==null&&<p>{ru?"Средняя цена":"Average price"}: {n(l.average)} USDT · {ru?"Отклонение от mid":"Mid deviation"}: {n(l.deviation)} bps</p>}
              </div>)}
            </section>)}
          </div>}
          <p className="synapse-scope">{ru?"Расчёт по одному снимку, без комиссий, задержек и изменения рынка. Не гарантия исполнения и не рекомендация объёма.":"Single-snapshot estimate, excluding fees, latency and market changes. Not an execution guarantee or size recommendation."}</p>
        </details>}
        {r.source!=="depth"&&<details><summary>{ru?"Динамика деривативов":"Derivatives dynamics"}</summary>
          {r.derivatives===null?<p className="synapse-scope">{ru?"Нет проверенного предыдущего снимка для сравнения.":"No verified previous snapshot for comparison."}</p>:<div>
            <p>{ru?"Предыдущее → текущее":"Previous → current"}: {n(r.derivatives.previous)} → {n(r.derivatives.current)}{r.derivatives.unit==="bps"?"%":""}</p>
            <p>{ru?"Изменение":"Change"}: {r.derivatives.change>0?"+":""}{n(r.derivatives.change)} {r.derivatives.unit==="bps"?"bps":ru?"ед. источника":"provider units"}</p>
            {r.derivatives.unit==="quantity"&&<p>{ru?"Изменение, %":"Change, %"}: {r.derivatives.changePct===null?"—":n(r.derivatives.changePct)+"%"}</p>}
            <p className="synapse-scope">{new Date(r.derivatives.previousMs).toISOString()} → {new Date(r.derivatives.currentMs).toISOString()}</p>
            <p>{ru?"Предыдущий снимок":"Previous snapshot"}: <code>{r.derivatives.previousId}</code></p>
          </div>}
          <p className="synapse-scope">{ru?"Не определяет преобладание лонгов/шортов или будущий funding.":"Does not determine long/short dominance or future funding."}</p>
        </details>}
        <details><summary>{ru?"Идентификатор снимка":"Snapshot identifier"}</summary><code>{r.id}</code></details></div>)}</dl>}
    <p className="synapse-scope">{ru?"Раздельные снимки, не поток. Не использованы в гипотезе или Risk Firewall.":"Separate snapshots, not streaming. Not used in the hypothesis or Risk Firewall."}</p>
  </section>;
}

type MicroSource="depth"|"open_interest"|"funding";
function MicrostructureRefresh({symbol,ru}:{symbol:SymbolId;ru:boolean}){
  const [source,setSource]=useState<MicroSource>("depth");
  const [snapshot,setSnapshot]=useState<unknown>(null);
  const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
  const [now,setNow]=useState(()=>Date.now());
  const pending=useRef<AbortController|null>(null);
  function reset(){pending.current?.abort();setSnapshot(null);setBusy(false);setFailed(false);}
  useEffect(()=>{
    const sub=vetoChartsSupabase()?.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"||event==="SIGNED_IN")reset();
    });
    return()=>{pending.current?.abort();sub?.data.subscription.unsubscribe();};
  },[]);
  useEffect(()=>{
    if(!snapshot)return;
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return()=>window.clearInterval(timer);
  },[snapshot]);
  async function refresh(){
    if(busy)return;
    reset();
    const controller=new AbortController();pending.current=controller;
    setBusy(true);
    try{
      const {data}=await vetoChartsSupabase()?.auth.getSession()??{data:null};
      if(controller.signal.aborted||!data?.session?.access_token)throw Error("AUTH");
      const response=await fetch("/api/veto-synapse",{method:"POST",signal:controller.signal,cache:"no-store",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},
        body:JSON.stringify({action:"microstructure_refresh",payload:{source,symbol}})});
      if(!response.ok)throw Error("UNAVAILABLE");
      const result:unknown=await response.json(),c=obj(result),facts=obj(c?.["facts"]),row=obj(facts?.[source]);
      if(!c||c["persisted"]!==false||c["version"]!=="microstructure-context-v1"||c["symbol"]!==symbol||
        c["decision"]!=="WAIT"||c["grants_execution_authority"]!==false||c["used_for_hypothesis"]!==false||
        !facts||Object.keys(facts).length!==1||row?.["persisted"]!==false)throw Error("INVALID");
      if(!controller.signal.aborted){setNow(Date.now());setSnapshot(result);}
    }catch{if(!controller.signal.aborted)setFailed(true);}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  return <section aria-label={ru?"Запрос текущего снимка":"Request current snapshot"}>
    <h3>{ru?"Запрос текущего снимка":"Request current snapshot"}</h3>
    <p className="synapse-scope">{ru?"Один запрос к выбранному источнику по нажатию. Только исследование; снимок не сохраняется.":"One request to the selected source per click. Research only; snapshot is not persisted."}</p>
    <div className="synapse-brief-controls"><label>{ru?"Источник":"Source"}
      <select value={source} disabled={busy} onChange={e=>{reset();setSource(e.target.value as MicroSource);}}>
        <option value="depth">Binance.US Spot · {ru?"Стакан":"Order book"}</option>
        <option value="open_interest">Binance USD-M · Open Interest</option>
        <option value="funding">Binance USD-M · Funding</option>
      </select></label>
      <button type="button" disabled={busy} onClick={()=>void refresh()}>{busy?(ru?"Проверяем…":"Checking…"):(ru?"Запросить снимок":"Request snapshot")}</button></div>
    {failed&&<p role="status">{ru?"Источник не разрешён, лимит достигнут или снимок недоступен.":"Source not approved, quota reached, or snapshot unavailable."}</p>}
    {snapshot!==null&&<Microstructure input={snapshot} symbol={symbol} ru={ru} now={now}/>}
  </section>;
}

function MarketRegime({brief,ru}:{brief:Brief;ru:boolean}){
  const r=obj(brief.market_regime);
  if(!r||r["version"]!=="closed-bar-regime-v1"||r["evidence_id"]!==brief.evidence.id||
     r["observed_ms"]!==brief.evidence.observation_time_ms||r["decision"]!=="WAIT"||
     r["grants_execution_authority"]!==false||r["liquidity_status"]!=="NOT_MEASURED")return null;
  const trend={TREND_UP:["Рост","Uptrend"],TREND_DOWN:["Снижение","Downtrend"],FLAT:["Без движения","Flat"],
    RANGE_LIKE:["Боковое движение","Range-like"],MIXED:["Смешанный","Mixed"]} as const;
  const structures={HIGHER_HIGH_HIGHER_LOW:["Растущие экстремумы","Higher highs and lows"],LOWER_HIGH_LOWER_LOW:["Снижающиеся экстремумы","Lower highs and lows"],
    INSIDE_OR_EQUAL:["Внутренний или равный диапазон","Inside or equal range"],OUTSIDE:["Расширение диапазона","Outside range"],MIXED:["Смешанная структура","Mixed structure"]} as const;
  const volatility={EXPANDING:["Растёт","Expanding"],CONTRACTING:["Снижается","Contracting"],COMPARABLE:["Сопоставима","Comparable"],
    BASELINE_ZERO:["База близка к нулю","Near-zero baseline"]} as const;
  if(typeof r["trend"]!=="string"||!Object.hasOwn(trend,r["trend"])||typeof r["structure"]!=="string"||!Object.hasOwn(structures,r["structure"])||
     typeof r["volatility_state"]!=="string"||!Object.hasOwn(volatility,r["volatility_state"])||
     !finite(r["efficiency_24h"])||r["efficiency_24h"]<0||r["efficiency_24h"]>1||
     (r["relative_base_volume"]!==null&&(!finite(r["relative_base_volume"])||r["relative_base_volume"]<0)))return null;
  const i=ru?0:1,n=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumFractionDigits:2}).format(v);
  return <section aria-label={ru?"Режим рынка":"Market regime"}>
    <h3>{ru?"Режим рынка":"Market Regime"}</h3>
    <dl className="synapse-brief-metrics">
      <div><dt>{ru?"Направление":"Trend"}</dt><dd>{trend[r["trend"] as keyof typeof trend][i]}</dd></div>
      <div><dt>{ru?"Структура диапазонов":"Range structure"}</dt><dd>{structures[r["structure"] as keyof typeof structures][i]}</dd></div>
      <div><dt>{ru?"Эффективность движения":"Path efficiency"}</dt><dd>{n(r["efficiency_24h"]*100)}%</dd></div>
      <div><dt>{ru?"Относительная волатильность":"Relative volatility"}</dt><dd>{volatility[r["volatility_state"] as keyof typeof volatility][i]}</dd></div>
      <div><dt>{ru?"Объём к предыдущим 24ч":"Volume vs prior 24h"}</dt><dd>{r["relative_base_volume"]===null?"—":n(r["relative_base_volume"])+"×"}</dd></div>
    </dl>
    <p className="synapse-scope">{ru?"Эвристика закрытых свечей; экстремумы сравнивают два 24ч диапазона. Объём не измеряет ликвидность стакана.":"Closed-bar heuristic; extremes compare two 24h ranges. Volume does not measure order-book liquidity."}</p>
  </section>;
}

function ChallengeAssessment({brief,ru}:{brief:Brief;ru:boolean}){
  const a=obj(brief.challenge_assessment);
  if(!a||a["version"]!=="research-challenge-v1"||a["evidence_id"]!==brief.evidence.id||
    a["primary_direction"]!==brief.hypothesis.direction||a["alignment"]!==brief.timeframe_alignment||
    a["decision"]!=="WAIT"||a["risk_firewall_status"]!=="NOT_EVALUATED"||
    a["grants_execution_authority"]!==false||a["probability"]!==null||a["expected_value"]!==null||
    !Array.isArray(a["alternatives"]))return null;
  const directions=(["UP","DOWN"] as const).filter(d=>d!==brief.hypothesis.direction);
  if(a["alternatives"].length!==directions.length)return null;
  for(let i=0;i<directions.length;i++){
    const alt=obj(a["alternatives"][i]),rule=obj(alt?.["condition"]),up=directions[i]==="UP";
    if(!alt||!rule||alt["direction"]!==directions[i]||alt["status"]!=="UNPROVEN"||
      rule["metric"]!=="closed_price"||rule["operator"]!==(up?">":"<")||
      rule["threshold"]!==(up?brief.facts.range_high_24h:brief.facts.range_low_24h))return null;
  }
  const n=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:12}).format(v);
  return <section aria-label={ru?"Проверка гипотезы":"Challenge assessment"}>
    <h3>{ru?"Альтернативные сценарии":"Alternative scenarios"}</h3>
    {directions.map(d=><p key={d}>{d==="UP"?(ru?"Пробой вверх":"Upside breakout"):(ru?"Пробой вниз":"Downside breakout")} ·
      {ru?" закрытие ":" close "}{d==="UP"?">":"<"} {n(d==="UP"?brief.facts.range_high_24h:brief.facts.range_low_24h)} USDT</p>)}
    <p className="synapse-scope">{ru?"Условия исследования, не прогнозы. Risk Firewall не оценён; вероятность, издержки и математическое ожидание не установлены.":"Research conditions, not forecasts. Risk Firewall not evaluated; probability, costs and expected value are not established."}</p>
  </section>;
}

function CrossMarketPanel({brief,symbol,ru,now}:{brief:Brief;symbol:SymbolId;ru:boolean;now:number}){
  const data=parseCrossMarket(brief.cross_market_context,symbol,brief.evidence.observation_time_ms,now);
  const n=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:6}).format(v);
  const signed=(v:number)=> (v>0?"+":"")+n(v);
  return <section aria-label={ru?"Межактивный анализ":"Cross-market intelligence"}>
    <h3>{ru?"Межактивный анализ":"Cross-Market Intelligence"}</h3>
    <p className="synapse-scope">{ru?"Архивные наблюдения Binance.US Spot · USDT · закрытые свечи 1ч; отдельные доказательства от текущего обзора.":"Archived Binance.US Spot observations · USDT · closed 1h candles; separate evidence from the current brief."}</p>
    {!data||data.pairs.length===0?<p role="status">{ru?"Нет синхронизированных проверенных наблюдений.":"No synchronized verified observations."}</p>:<>
      <p>{ru?"Конец окна":"Window end"}: {new Date(data.observed).toISOString()}</p>
      {data.pairs.map(p=><section key={p.peer}>
        <h4>{symbol} / {p.peer}</h4>
        {p.windows.map(w=><div key={w.hours}>
          <p><strong>{w.hours}h</strong> · {w.samples} {ru?"часовых доходностей":"hourly returns"}</p>
          <dl className="synapse-brief-metrics">
            <div><dt>{ru?"Корреляция Пирсона":"Pearson correlation"}</dt><dd>{w.correlation===null?"—":n(w.correlation)}</dd></div>
            <div><dt>{symbol}</dt><dd>{signed(w.leftReturn)}%</dd></div>
            <div><dt>{p.peer}</dt><dd>{signed(w.rightReturn)}%</dd></div>
            <div><dt>{ru?"Разность доходностей":"Return difference"}</dt><dd>{signed(w.relative)} {ru?"п.п.":"pp"}</dd></div>
            <div><dt>{ru?"Совпадение направлений":"Direction agreement"}</dt><dd>{n(w.agreement*100)}%</dd></div>
          </dl>
          {w.correlation===null&&<p className="synapse-scope">{ru?"Корреляция не определена при почти нулевой дисперсии.":"Correlation undefined for near-zero variance."}</p>}
        </div>)}
        <details><summary>{ru?"Архивные доказательства":"Archive evidence"}</summary>
          <p>{symbol} · {new Date(p.leftAvailable).toISOString()}</p><code>{p.leftId}</code>
          <p>{p.peer} · {new Date(p.rightAvailable).toISOString()}</p><code>{p.rightId}</code>
        </details>
      </section>)}
      {data.missing.length>0&&<p className="synapse-scope">{ru?"Нет сопоставимых данных":"No comparable data"}: {data.missing.join(", ")}</p>}
    </>}
    <p className="synapse-scope">{ru?"Описательная статистика малой выборки. Не доказывает причинность, опережение или прогноз; не используется в гипотезе. Акции, FX и металлы не включены.":"Descriptive small-sample statistics. Not causality, lead-lag or a forecast; not used in the hypothesis. Equities, FX and metals are not included."}</p>
  </section>;
}

function HypothesisPanel({brief,symbol,ru,copilotWatch=false}:{brief:Brief;symbol:SymbolId;ru:boolean;copilotWatch?:boolean}){
  const b=parseBook(brief.hypothesis_book,symbol);
  const [archive,setArchive]=useState<Archive|null>(null),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>{
    const sub=vetoChartsSupabase()?.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"||event==="SIGNED_IN"){pending.current?.abort();setArchive(null);setBusy(false);setFailed(false);}
    });
    return()=>{pending.current?.abort();sub?.data.subscription.unsubscribe();};
  },[]);
  async function check(){
    pending.current?.abort();const controller=new AbortController();pending.current=controller;
    setBusy(true);setArchive(null);setFailed(false);
    try{
      const {data}=await vetoChartsSupabase()?.auth.getSession()??{data:null};
      if(controller.signal.aborted||!data?.session?.access_token)throw Error("AUTH");
      const response=await fetch("/api/veto-synapse?"+new URLSearchParams({view:"hypothesis_outcome",symbol}),{headers:{Authorization:"Bearer "+data.session.access_token},signal:controller.signal,cache:"no-store"});
      if(!response.ok)throw Error("UNAVAILABLE");
      const parsed=parseArchive(await response.json(),symbol,Date.now());
      if(!parsed)throw Error("NO_VERIFIED_ARCHIVE");
      if(!controller.signal.aborted)setArchive(parsed);
    }catch{if(!controller.signal.aborted)setFailed(true);}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  if(!b||b.evidenceId!==brief.evidence.id||b.origin!==brief.evidence.observation_time_ms||b.known!==brief.evidence.ingestion_time_ms||b.direction!==brief.hypothesis.direction||b.low!==brief.facts.range_low_24h||b.high!==brief.facts.range_high_24h)return null;
  const n=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:12}).format(v);
  const label=(k:Kind)=>k==="UP_FIRST"?(ru?"Первый выход вверх":"First upside exit"):k==="DOWN_FIRST"?(ru?"Первый выход вниз":"First downside exit"):(ru?"Нет выхода за 24 часа":"No exit in 24 hours");
  return <section aria-label={ru?"Книга гипотез":"Hypothesis book"}>
    <h3>{ru?"Книга гипотез":"Hypothesis Book"}</h3>
    <p>{ru?"Три конкурирующих недоказанных сценария.":"Three competing unproven scenarios."}</p>
    <p>{label("UP_FIRST")} · {ru?"Первое закрытие выше":"First close above"} {n(b.high)} USDT</p>
    <p>{label("DOWN_FIRST")} · {ru?"Первое закрытие ниже":"First close below"} {n(b.low)} USDT</p>
    <p>{label("NO_EXIT")} · {ru?"Все 24 закрытия в диапазоне включительно":"All 24 closes inside inclusive range"} {n(b.low)} – {n(b.high)} USDT</p>
    <p className="synapse-scope">{ru?"Горизонт до":"Horizon until"} {new Date(b.expires).toISOString()} · {ru?"Вероятности и преимущество не установлены.":"Probability and edge not established."}</p>
    <details><summary>{ru?"Идентификатор книги":"Book identity"}</summary><code>{b.id}</code></details>
    {copilotWatch&&<Suspense fallback={null}><HypothesisWatchBridge key={b.id} book={b} symbol={symbol} archive={archive} ru={ru}/></Suspense>}
    <h4>{ru?"Архивная проверка":"Archive outcome"}</h4>
    <p className="synapse-scope">{ru?"Один ранее опубликованный 24-часовой сценарий из архива наблюдений. Только по запросу; не статистика точности.":"One previously published 24-hour scenario from observation memory. On demand only; not accuracy statistics."}</p>
    <button type="button" disabled={busy} onClick={()=>void check()}>{busy?(ru?"Проверяем…":"Checking…"):(ru?"Проверить архивный исход":"Check archived outcome")}</button>
    {failed&&<p role="status">{ru?"Проверенный архивный сценарий недоступен.":"Verified archived scenario unavailable."}</p>}
    {archive&&<div role="status">
      <p>{new Date(archive.book.origin).toISOString()} → {new Date(archive.book.expires).toISOString()}</p>
      <p>{ru?"Опубликовано":"Published"}: {new Date(archive.published).toISOString()}</p>
      <p>{archive.winner?label(archive.winner):archive.state==="PENDING"?(ru?"Недостаточно наблюдений":"Insufficient observations"):(ru?"Невозможно установить порядок событий":"First-exit ordering inconclusive")}</p>
      {archive.evaluated!==null&&archive.close!==null&&<p>{new Date(archive.evaluated).toISOString()} · {n(archive.close)} USDT</p>}
      <details><summary>{ru?"Доказательства":"Evidence"}</summary><p><code>{archive.book.evidenceId}</code></p>{archive.evidenceId&&<p><code>{archive.evidenceId}</code></p>}</details>
    </div>}
    <p className="synapse-scope">{ru?"Исход — проверка условия по закрытым свечам, не прибыль и не подтверждение прогностической способности.":"Outcome checks closed-candle conditions, not profit or predictive skill."}</p>
  </section>;
}

function ReasoningPanel({brief,symbol,ru,now}:{brief:Brief;symbol:SymbolId;ru:boolean;now:number}){
  const r=parseReasoning(brief.financial_reasoning,symbol,brief.evidence.id,brief.evidence.observation_time_ms,brief.evidence.ingestion_time_ms,[brief.facts.return_1h_pct,brief.facts.last_complete_4h_return_pct,brief.facts.return_24h_pct],now);
  const conclusions:Record<string,[string,string]>={"DIRECTION_CONFLICT":["Направления противоречат друг другу","Observed directions disagree"],"NO_DIRECTION":["Нет наблюдаемого направления","No observed direction"],"DIRECTIONAL_OBSERVATION_ONLY":["Наблюдаемое направление, не прогноз","Observed direction, not a forecast"]};
  const conflicts:Record<string,[string,string]>={"FOUR_HOUR_VS_DAILY":["4ч и 24ч расходятся","4h and 24h disagree"],"HOURLY_VS_DAILY":["1ч и 24ч расходятся","1h and 24h disagree"],"REGIME_VS_DAILY":["Режим и 24ч расходятся","Regime and 24h disagree"]};
  const direction:Record<string,[string,string]>={"UP":["Рост","Up"],"DOWN":["Снижение","Down"],"FLAT":["Без изменения","Flat"]};
  const i=ru?0:1;
  return <section aria-label={ru?"Финансовое заключение":"Financial reasoning"}>
    <h3>{ru?"Финансовое заключение":"Financial Reasoning"}</h3>
    {!r?<p role="status">{ru?"Проверенное заключение недоступно.":"Verified conclusion unavailable."}</p>:<>
      <p><strong>WAIT</strong> · {conclusions[r.conclusion]?.[i]}</p>
      <dl className="synapse-brief-metrics">{r.directions.map((d,j)=><div key={j}><dt>{["1h","4h","24h"][j]}</dt><dd>{direction[d]?.[i]}</dd></div>)}</dl>
      {r.contradictions.length>0&&<ul>{r.contradictions.map(c=><li key={c}>{conflicts[c]?.[i]}</li>)}</ul>}
      <p className="synapse-scope">{ru?"Один источник направленного наблюдения; таймфреймы не независимы.":"One directional observation source; timeframes are not independent."}</p>
      <details><summary>{ru?"Дополнительный контекст на момент расчёта":"Supplemental context at calculation time"}</summary>
        {r.context.length===0?<p>{ru?"Нет проверенного дополнительного контекста.":"No verified supplemental context."}</p>:r.context.map(c=><div key={c.source}><p>{c.kind==="MACRO"?(ru?"Макро":"Macro"):(ru?"Межактивный":"Cross-market")} · {c.source}</p><code>{c.id}</code></div>)}
        <p>{ru?"Не использован как независимое подтверждение направления.":"Not used as independent directional confirmation."}</p>
      </details>
      <p>{ru?"Не установлены преимущество, вероятность, издержки, риск-мандат и причинная связь.":"Edge, probability, costs, risk mandate and causality are not established."}</p>
    </>}
  </section>;
}

function GlobalContext({input,ru,cutoff}:{input:unknown;ru:boolean;cutoff:number}){
  const g=obj(input),facts=obj(g?.["facts"]);
  const rows:{label:string;value:string;period:string;id:string}[]=[];
  const sources=[
    ["bls_cpi","CPI_U_NSA_YOY","yoy_pct",ru?"CPI США, г/г":"US CPI YoY","%"],
    ["ecb_fx","EUR_USD_REFERENCE","usd_per_eur","EUR/USD", ""],
    ["treasury_yields","US_TREASURY_10Y_2Y","spread_bps",ru?"Кривая США 10Y–2Y":"US 10Y–2Y curve"," bps"],
    ["sec_edgar","SEC_ANNUAL_GROWTH","annual_change_pct",ru?"SEC · годовое изменение":"SEC · annual change","%"],
  ] as const;
  if(g?.["version"]==="global-context-v1"&&g["as_of_ms"]===cutoff&&
    ["READY","PARTIAL"].includes(String(g["status"]))&&g["causal_attribution"]===false&&facts){
    for(const [source,metric,key,label,unit] of sources){
      const r=obj(facts[source]),v=obj(r?.["values"]),value=v?.[key];
      const stamp=r?.["available_at_ms"],period=r?.["observation_period"],id=r?.["evidence_id"];
      if(!r||r["source"]!==source||r["metric"]!==metric||r["quality"]!=="VALIDATED_SOURCE_SCHEMA"||
        !finite(stamp)||stamp!==r["captured_ms"]||stamp>cutoff||
        typeof period!=="string"||!/^\d{4}-\d{2}(-\d{2})?$/.test(period)||
        typeof id!=="string"||!/^[a-f0-9]{64}$/.test(id)||
        typeof value!=="string"||value.length>40||!Number.isFinite(Number(value)))continue;
      const entity=source==="sec_edgar"&&typeof v?.["cik"]==="number"&&typeof v?.["concept"]==="string"?
        label+" · CIK "+v["cik"]+" · "+v["concept"]:label;
      rows.push({label:entity,value:value+unit,period,id});
    }
  }
  return <section aria-label={ru?"Глобальный контекст":"Global context"}>
    <h3>{ru?"Глобальный контекст":"Global Context"}</h3>
    {rows.length===0?<p className="synapse-scope">{ru?"Подтверждённые глобальные данные недоступны.":"Verified global data is unavailable."}</p>:
      <dl className="synapse-brief-metrics">{rows.map(r=><div key={r.id}><dt>{r.label}</dt><dd>{r.value}</dd>
        <p className="synapse-scope">{r.period}</p><details><summary>{ru?"Доказательство":"Evidence"}</summary><code>{r.id}</code></details></div>)}</dl>}
    <p className="synapse-scope">{ru?"Контекст не доказывает причину движения криптовалют. Покрытие ограничено.":"Context does not establish causation for crypto moves. Coverage is limited."}</p>
  </section>;
}

export function MarketBriefPanel({ru,initialSymbol,copilotWatch=false}:{ru:boolean;initialSymbol:SymbolId;copilotWatch?:boolean}){
  const [symbol,setSymbol]=useState<SymbolId>(initialSymbol);
  const [brief,setBrief]=useState<Brief|null>(null);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{
    if(!brief)return;
    setNow(Date.now());
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return()=>window.clearInterval(timer);
  },[brief]);
  const stale=brief!==null&&now-brief.evidence.observation_time_ms>=7200000;
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>{
    pending.current?.abort();
    setSymbol(initialSymbol);setBrief(null);setBusy(false);setFailed(false);
  },[initialSymbol]);
  useEffect(()=>{
    const sub=vetoChartsSupabase()?.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"||event==="SIGNED_IN"){
        pending.current?.abort();setBrief(null);setBusy(false);setFailed(false);
      }
    });
    return()=>{pending.current?.abort();sub?.data.subscription.unsubscribe();};
  },[]);
  async function refresh(){
    pending.current?.abort();
    const controller=new AbortController();pending.current=controller;
    setBusy(true);setFailed(false);setBrief(null);
    try{
      const {data}=await vetoChartsSupabase()?.auth.getSession()??{data:null};
      if(!data?.session?.access_token)throw Error("AUTH");
      const result=await fetch("/api/veto-synapse?"+new URLSearchParams({view:"market_brief",symbol}),{
        headers:{Authorization:"Bearer "+data.session.access_token},signal:controller.signal});
      if(!result.ok)throw Error("UNAVAILABLE");
      const parsed=parseBrief(await result.json(),symbol);
      if(!parsed)throw Error("INVALID");
      if(!controller.signal.aborted){setNow(Date.now());setBrief(parsed);}
    }catch{if(!controller.signal.aborted)setFailed(true);}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  const n=(value:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumFractionDigits:4}).format(value);
  const pct=(value:number)=> (value>0?"+":"")+n(value)+"%";
  return <section className="synapse-market-brief" aria-label={ru?"Рыночный обзор":"Market brief"}>
    <header><h2>{ru?"Рыночный обзор":"Market Brief"}</h2><span>{ru?"Расчётный режим":"Rule-based"}</span></header>
    <p className="synapse-scope">{ru?"Закрытые свечи · Binance.US Spot · не торговый сигнал":"Closed candles · Binance.US Spot · not a trading signal"}</p>
    <div className="synapse-brief-controls">
      <label>{ru?"Актив":"Asset"}<select value={symbol} onChange={event=>{
        pending.current?.abort();setSymbol(event.target.value as SymbolId);setBrief(null);setBusy(false);setFailed(false);
      }}>{["BTCUSDT","ETHUSDT","SOLUSDT"].map(item=><option key={item}>{item}</option>)}</select></label>
      <button type="button" disabled={busy} onClick={()=>void refresh()}>{busy?(ru?"Анализируем…":"Analyzing…"):(ru?"Получить обзор":"Get brief")}</button>
    </div>
    <MicrostructureRefresh key={symbol} symbol={symbol} ru={ru}/>
    {failed&&<p role="status">{ru?"Подтверждённые рыночные данные сейчас недоступны.":"Verified market data is currently unavailable."}</p>}
    {brief&&<div aria-live="polite">
      {stale&&<p role="status">{ru?"Исторический срез: данные устарели. Обновите обзор.":"Historical snapshot: data is stale. Refresh the brief."}</p>}
      <p><strong>WAIT</strong> · {brief.timeframe_alignment==="ALIGNED"?(ru?"Направления 4ч и 24ч согласованы.":"4h and 24h directions align."):(ru?"Направления 4ч и 24ч конфликтуют.":"4h and 24h directions conflict.")}</p>
      <dl className="synapse-brief-metrics">
        {[[ru?"Закрытие 1ч":"1h close",n(brief.facts.close)+" USDT"],["1h",pct(brief.facts.return_1h_pct)],["4h",pct(brief.facts.last_complete_4h_return_pct)],["24h",pct(brief.facts.return_24h_pct)],
          [ru?"Волатильность 1ч (24ч выборка)":"Hourly volatility (24h sample)",n(brief.facts.realized_hourly_log_volatility_24h_pct)+"%"],
          [ru?"Диапазон 24ч":"24h range",n(brief.facts.range_low_24h)+" – "+n(brief.facts.range_high_24h)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <p>{ru?"Гипотеза продолжения направления не доказана. Снимки стакана, funding и OI не входят в её расчёт; новости не проверены.":"Directional continuation is unproven. Order book, funding and OI snapshots are not used in its calculation; news is unverified."}</p>
      {!stale&&<ReasoningPanel brief={brief} symbol={symbol} ru={ru} now={now}/>}
      {!stale&&<Microstructure input={brief.microstructure_context} symbol={symbol} ru={ru} now={now}/>}
      {!stale&&<MarketRegime brief={brief} ru={ru}/>}
      {!stale&&<ChallengeAssessment brief={brief} ru={ru}/>}
      {!stale&&<HypothesisPanel key={brief.evidence.id} brief={brief} symbol={symbol} ru={ru} copilotWatch={copilotWatch}/>}
      {!stale&&<CrossMarketPanel brief={brief} symbol={symbol} ru={ru} now={now}/>}
      {!stale&&<GlobalContext input={brief.global_context} ru={ru} cutoff={brief.evidence.ingestion_time_ms}/>}
      <details><summary>{ru?"Доказательства и время наблюдения":"Evidence and observation time"}</summary>
        <p>Binance.US · {symbol} · 1h · {brief.evidence.bar_count} {ru?"свечей":"candles"}</p>
        <p>{new Date(brief.evidence.observation_time_ms).toISOString()} UTC</p>
        <p>Evidence ID: <code>{brief.evidence.id}</code></p>
      </details>
    </div>}
  </section>;
}
