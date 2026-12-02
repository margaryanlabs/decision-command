import { useActiveAsset } from "@/lib/active-asset-context";
import { Link } from "@tanstack/react-router";
import { Activity, ArrowRight, Clock3, FlaskConical, ShieldCheck, TriangleAlert } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMarketStateTimeline } from "@/data/intelligence/use-market-state-timeline";
import { calculateMr02Report, MR02_ASSETS, type Mr02Asset, type Mr02Row, type Mr02Input } from "@/domain/research-mr02-cross-asset";
import { ResearchSynchronyMr03 } from "@/components/research/research-synchrony-mr03";
import { calculateMr03 } from "@/domain/research-mr03-synchrony";
import { HypothesisDiscoveryMr04 } from "@/components/research/hypothesis-discovery-mr04";
import { useI18n } from "@/lib/i18n";
import "./cross-asset-research-mr02.css";

const colors={BTC:"#ff8872",ETH:"#b4bccd",SOL:"#9fd0b2"} as const;
function StatusTag({status}:{status:Mr02Row["status"]}){
  return <span className="mr02-state" data-status={status}>{status.replaceAll("_"," ")}</span>;
}
function ResearchAssetCard({row,active,onSelect,ru}:{row:Mr02Row;active:boolean;onSelect:()=>void;ru:boolean}){
  const ready=row.status==="OBSERVED";
  return <button type="button" onClick={onSelect} aria-pressed={active}
    className="mr02-asset-card" aria-label={row.symbol+" "+row.status}>
    <div className="mr02-asset-card__top"><strong>{row.symbol}</strong><StatusTag status={row.status}/></div>
    <div className="mr02-asset-card__metric"><b>{row.status==="UNAVAILABLE"||row.status==="CONNECTING"?"—":row.observed}</b><span>{ru?"сохранённых событий за 60 минут":"observed events / 60 min"}</span></div>
    <div className="mr02-asset-card__stat"><span>{ru?"Переходы состояний":"Recorded transitions"}</span><b>{row.status==="UNAVAILABLE"||row.status==="CONNECTING"?"—":row.transitions}</b></div>
    <div className="mr02-asset-card__stat"><span>{ru?"Быстрые переходы ≤30s":"Changes ≤30s"}</span><b>{row.status==="UNAVAILABLE"||row.status==="CONNECTING"?"—":row.fastChanges}</b></div>
    <div className="mr02-asset-card__bar"><i style={{background:colors[row.symbol],width:ready?"100%":row.observed?"32%":"0%"}}/></div>
  </button>;
}
function formatted(at:number,ru:boolean){
  return new Date(at).toLocaleTimeString(ru?"ru-RU":"en-US",{
    timeZone:"UTC",hour:"2-digit",minute:"2-digit",
  })+" UTC";
}
export function CrossAssetResearchMr02({compact=false,showDiscovery=false}:{compact?:boolean;showDiscovery?:boolean}){
  const {locale}=useI18n(),ru=locale==="ru";
  const { symbol: globalSymbol, setSymbol: setSelected } = useActiveAsset();
  const selected: Mr02Asset = MR02_ASSETS.includes(globalSymbol as Mr02Asset) ? globalSymbol as Mr02Asset : "BTC";
  const btc=useMarketStateTimeline("BTC",60);
  const eth=useMarketStateTimeline("ETH",60);
  const sol=useMarketStateTimeline("SOL",60);
  const now=Math.min(btc.now,eth.now,sol.now);
  const inputs:Mr02Input[]=[
    {symbol:"BTC",points:btc.points,transport:btc.transport,sourceCapped:btc.sourceCapped},
    {symbol:"ETH",points:eth.points,transport:eth.transport,sourceCapped:eth.sourceCapped},
    {symbol:"SOL",points:sol.points,transport:sol.transport,sourceCapped:sol.sourceCapped},
  ];
  const report=calculateMr02Report(inputs,now);
  const active=report.rows.find(row=>row.symbol===selected)??report.rows[0]!;
  const discoverySource=showDiscovery?calculateMr03(inputs,report,now):null;
  const timeBars=report.buckets.map(slot=>({...slot,label:formatted(slot.at,ru)}));
  const verifiedCount=report.rows.filter(r=>r.status==="OBSERVED").length;
  const hasAny=report.rows.some(r=>r.observed>0);
  return <>
    {discoverySource&&<HypothesisDiscoveryMr04 source={discoverySource}/>}
    <section className={"mr02"+(compact?" mr02--compact":"")}
      aria-label={ru?"Исследование состояний трех рынков MR-02":"MR-02 cross-market observational science"}>
    <header className="mr02-head">
      <div>
        <div className="mr02-kicker"><FlaskConical size={16}/> FINANCIAL FRONTIER / MR-02 · MULTI-ASSET OBSERVATION</div>
        <h2>{ru?"Три рынка.":"Three markets."}<br/><em>{ru?"Одна проверяемая реальность.":"One observable record."}</em></h2>
        <p>{ru
          ?"Независимо читаем реальные журналы BTC, ETH и SOL. Сравниваем число зафиксированных переходов и частоту их появления, не выдавая эту активность за предсказание цены."
          :"Independently read the BTC, ETH and SOL market-state journals. Compare actual recorded transitions and their frequency — never rebrand observation frequency as a price forecast."}</p>
      </div>
      <div className="mr02-control"><span><Activity size={15}/> READ-ONLY OBSERVATION</span>
        <strong>{verifiedCount} / 3</strong>
        <small>{ru?"источника с достаточными свежими наблюдениями":"sources with enough recent observations"}</small>
      </div>
    </header>
    <div className="mr02-grid" role="group" aria-label={ru?"Выберите исследуемый актив":"Selected research market"}>
      {report.rows.map(row=><ResearchAssetCard key={row.symbol} row={row} active={selected===row.symbol} onSelect={()=>setSelected(row.symbol)} ru={ru}/>)}
    </div>
    <div className="mr02-visuals">
      <article className="mr02-chart">
        <div className="mr02-chart__head"><strong>{ru?"Когда происходили события":"When events were actually recorded"}</strong><span>6 × 10MIN · UTC</span></div>
        <p>{ru?"Каждый столбец — число записанных переходов состояния за десятиминутный интервал. Пропущенные данные не дорисовываются."
          :"Each bar counts stored market-state entries during a 10-minute interval. Missing sources are never interpolated."}</p>
        {hasAny?<div className="mr02-chart__canvas" role="img" aria-label="Observed market-state events by instrument and 10-minute UTC bucket">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={timeBars} margin={{top:16,right:10,bottom:10,left:0}} barGap={3}>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,.08)" strokeDasharray="4 8"/>
              <XAxis dataKey="label" tick={{fill:"#9ca9b7",fontSize:11}} axisLine={false} tickLine={false}/>
              <YAxis allowDecimals={false} tick={{fill:"#a6b2c2",fontSize:11}} axisLine={false} tickLine={false} width={34}/>
              <Tooltip contentStyle={{background:"#0e141b",border:"1px solid rgba(255,255,255,.2)",borderRadius:12,fontSize:12}}/>
              <Legend iconSize={9} wrapperStyle={{fontSize:12}}/>
              {MR02_ASSETS.map(symbol=><Bar key={symbol} dataKey={symbol} name={symbol}
                fill={colors[symbol]} radius={[3,3,0,0]} isAnimationActive={false}/>)}
            </BarChart>
          </ResponsiveContainer>
        </div>:<div className="mr02-no-data"><TriangleAlert size={21}/>{ru?"Нет проверенных событий для сравнения":"No observed events available to compare"}</div>}
      </article>
      <article className="mr02-dossier">
        <div className="mr02-chart__head"><strong>MR-02 / {active.symbol}</strong><StatusTag status={active.status}/></div>
        <h3>{ru?"Как менялось состояние?":"What states were recorded?"}</h3>
        <div className="mr02-dossier__states">
          {(["READY","OBSERVE","WAIT","VETO","NO_DATA"] as const).map(state=>
            <div key={state}><span>{state.replaceAll("_"," ")}</span><strong>{active.observed?active.entries[state]:"—"}</strong></div>)}
        </div>
        <div className="mr02-dossier__fact"><span>{ru?"Медиана между изменениями":"Median inter-transition interval"}</span>
          <strong>{active.medianSeconds===null?"—":active.medianSeconds.toFixed(1)+"s"}</strong></div>
        <div className="mr02-dossier__fact"><span>{ru?"Последняя фактическая запись":"Last recorded state"}</span>
          <strong>{active.lastAt===null?"—":formatted(active.lastAt,ru)}</strong></div>
        <div className="mr02-dossier__warning"><ShieldCheck size={18}/>
          <span>{ru
            ?"Журнал сохраняет изменения состояний, а не каждый момент рынка. Счётчики НЕ показывают долю времени READY/WAIT. Для оценки доходности необходимы отдельные ценовые ряды, исполнение и независимая проверка."
            :"This journal records state changes, not every moment in the market. Counts are NOT time-weighted READY/WAIT duration. Trading-edge analysis requires separate prices, execution costs and independent replication."}</span>
        </div>
      </article>
    </div>
    <ResearchSynchronyMr03 inputs={inputs} report={report} now={now}/>
    {!showDiscovery&&<div className="mr02-footer"><div><FlaskConical size={17}/><span>{ru?"Следующий этап: автоматический скрининг 3 гипотез и проверка противоречий":"Next: screen three fixed hypotheses and inspect contradictions"}</span></div><Link to="/research-discovery">{ru?"Открыть Discovery Engine":"Open Discovery Engine"}<ArrowRight size={15}/></Link></div>}
    <footer className="mr02-footer"><div><Clock3 size={15}/><span>{ru?"Последнее событие в группе":"Last observed event across sources"}: {report.lastObservedAt===null?"—":formatted(report.lastObservedAt,ru)}</span></div>
      <Link to="/alpha-factory">{ru?"Открыть Alpha Factory":"Run Alpha Factory"}<ArrowRight size={15}/></Link>
    </footer>
    </section>
  </>;
}
