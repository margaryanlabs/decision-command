import {useEffect,useState,useMemo} from "react";
import {challengeStructure,challengeStructureLabel} from "@/domain/chart-conditional-challenge";
import {WORKSPACE_INTERVALS,type WorkspaceInterval} from "@/domain/chart-workspace";
import {nativeCandleSpan,type ChartCandleVenue} from "@/domain/chart-native-intervals";
import {buildNativeChartEvidence,chartResearchCockpit,researchTimeframeRelation} from "@/domain/chart-renderer-evidence";
import {isChartCloseCurrent,isChartSourceFetchRecent} from "@/domain/chart-source-receipt";
import type {AutoChartResult} from "@/domain/auto-chart-analysis";
import {useComparisonCandles} from "./veto-chart-workspace";
import {formatVetoPrice} from "@/domain/veto-price-format";

type Props={symbol:string;venue:ChartCandleVenue;interval:WorkspaceInterval;direction:AutoChartResult["direction"];ru:boolean};
export function VetoResearchMtf(props:Props){
 const {interval,venue,ru}=props;
 const options=WORKSPACE_INTERVALS.filter(tf=>tf!==interval&&nativeCandleSpan(venue,tf)!==null);
 const [choice,setChoice]=useState<WorkspaceInterval|null>(null);
 const active=choice&&options.includes(choice)?choice:null;
 return <div className="vdc-mtf" data-vcp-research-mtf data-trade-authorized="false">
   <b>{ru?"Контекст таймфреймов":"Timeframe context"}</b>
   <label>{ru?"Сравнить с":"Compare with"} <select value={active??""} onChange={e=>setChoice(options.find(tf=>tf===e.target.value)??null)}>
     <option value="">{ru?"Выбрать интервал":"Choose interval"}</option>
     {options.map(tf=><option key={tf} value={tf}>{tf.toUpperCase()}</option>)}
   </select></label>
   {active&&<MtfObservation key={JSON.stringify([props.symbol,venue,interval,active])} {...props} compare={active}/>}
   <small>{ru?"Сравнение структуры по закрытым свечам, не подтверждение сделки.":"Closed-bar structure comparison, not trade confirmation."}</small>
 </div>;
}
function MtfObservation({symbol,venue,interval,direction,ru,compare}:Props&{compare:WorkspaceInterval}){
 const snapshot=useComparisonCandles(symbol,compare,true,96);
 const [clock,setClock]=useState(()=>Date.now());
 useEffect(()=>{const timer=window.setInterval(()=>setClock(Date.now()),5000);return()=>window.clearInterval(timer)},[]);
 const now=Math.max(clock,snapshot.fetchedAt??0);
 const trusted=snapshot.status==="current"&&isChartSourceFetchRecent(snapshot.fetchedAt??0,now)&&isChartCloseCurrent(snapshot.rows.at(-1)?.closeTime??null,compare,now);
 const evidence=useMemo(()=>trusted?buildNativeChartEvidence(snapshot.rows,symbol,venue,compare,snapshot.fetchedAt??0):null,[trusted,snapshot.rows,snapshot.fetchedAt,symbol,venue,compare]);
 const observation=evidence&&evidence.result.lastCloseTime===snapshot.rows.at(-1)?.closeTime
   ?chartResearchCockpit({result:evidence.result,context:evidence.context,registry:evidence.objects,visibleClose:evidence.result.lastCloseTime,trusted,replaying:false}).observation:null;
 const relation=researchTimeframeRelation({direction},observation);
 const label={ALIGNED:ru?"Структуры совпадают":"Structures aligned",CONFLICT:ru?"Структуры расходятся":"Structures conflict",MIXED:ru?"Смешанная структура":"Mixed structure",UNAVAILABLE:ru?"Нет проверенного сравнения":"Comparison unavailable"}[relation];
 return <div data-vcp-mtf-relation={relation} data-vcp-mtf-interval={compare} role="status">
   <strong>{interval.toUpperCase()} / {compare.toUpperCase()} · {label}</strong>
   {observation&&evidence?<><p>{observation.direction??"—"} · RSI 14 {observation.rsi?.toFixed(1)??"—"} · ATR 14 {formatVetoPrice(observation.atr)}</p>
     <small>{evidence.context.source} · {new Date(observation.closeTime).toISOString()}</small>
     <div data-mtf-challenge>{(["ABOVE","BELOW"] as const).map(side=>{const state=challengeStructure(observation.direction,side);return <p key={side} data-mtf-challenge-side={side} data-challenge-structure={state}>{side==="ABOVE"?"↑":"↓"} {challengeStructureLabel(state,ru)}</p>})}</div></>:<p>{snapshot.status==="loading"?(ru?"Загрузка закрытых свечей…":"Loading closed bars…"):(ru?"Данные сравнения не подтверждены.":"Comparison data unverified.")}</p>}
 </div>;
}
