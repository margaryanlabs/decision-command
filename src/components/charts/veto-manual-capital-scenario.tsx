import {useEffect,useState} from "react";
import {manualAssets,manualCapitalScenario,type ManualCapitalRow} from "@/domain/veto-pcc-capital-allocation";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
const empty=():ManualCapitalRow[]=>manualAssets.map(asset=>({asset,amount:"",shock:asset==="USD"?"0":""}));
export function VetoManualCapitalScenario({ru,ownerId}:{ru:boolean;ownerId:string}){
 const [rows,setRows]=useState(empty),[allowed,setAllowed]=useState(false);
 useEffect(()=>{
  let alive=true,revision=0;
  const client=vetoChartsSupabase();
  const verify=async()=>{const n=++revision;try{const x=await client?.auth.getUser();if(alive&&n===revision)setAllowed(!x?.error&&x?.data.user?.id===ownerId);}catch{if(alive&&n===revision)setAllowed(false);}};
  const sub=client?.auth.onAuthStateChange((event,session)=>{
   if(event==="INITIAL_SESSION")return;
   if(event==="SIGNED_OUT"||session?.user.id!==ownerId){revision++;setAllowed(false);setRows(empty());}
  });
  void verify();
  return()=>{alive=false;revision++;sub?.data.subscription.unsubscribe();};
 },[ownerId]);
 const result=allowed?manualCapitalScenario(rows):null;
 const money=(n:number)=>new Intl.NumberFormat(ru?"ru-RU":"en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
 const set=(asset:string,key:"amount"|"shock",value:string)=>setRows(old=>old.map(r=>r.asset===asset?{...r,[key]:value}:r));
 return <section className="vi-panel" data-pcc-manual-capital="session-only">
  <h3>{ru?"Ручной портфель · сценарий":"Manual portfolio · scenario"}</h3>
  <p>{ru?"Вводите предполагаемую стоимость активов в USD и изменение цены в %. Пустые суммы исключаются. Только текущая сессия; не подтверждённый баланс, не прогноз. USD моделируется без изменения.":"Enter assumed asset values in USD and price changes in %. Blank amounts are excluded. Session-only, not verified balances or forecasts. USD is modeled as unchanged."}</p>
  {!allowed?<p role="status">{ru?"Требуется подтверждённая сессия.":"Verified session required."}</p>:<>
   <div className="pcc-capital-inputs">{rows.map(r=><div key={r.asset}><strong>{r.asset}</strong>
    <label>{ru?"Стоимость USD":"Value USD"}<input aria-label={r.asset+" USD"} inputMode="decimal" value={r.amount} maxLength={20} onChange={e=>set(r.asset,"amount",e.target.value)} placeholder="—"/></label>
    <label>{ru?"Сценарий %":"Scenario %"}<input aria-label={r.asset+(ru?" изменение %":" change %")} inputMode="decimal" value={r.shock} maxLength={20} disabled={r.asset==="USD"} onChange={e=>set(r.asset,"shock",e.target.value)} placeholder="—"/></label>
   </div>)}</div>
   <button type="button" className="vi-action" onClick={()=>setRows(empty())}>{ru?"Очистить сценарий":"Clear scenario"}</button>
   {!result?<p role="status">{ru?"Введите хотя бы одну положительную сумму и изменение для каждого выбранного криптоактива (от −100 до +1000%).":"Enter at least one positive amount and a shock for every selected crypto asset (−100 to +1000%)."}</p>:<>
    <div className="pcc-brief-metrics"><div><small>{ru?"Предполагаемый капитал":"Assumed capital"}</small><strong>{money(result.total)}</strong></div><div><small>{ru?"После сценария":"Stressed capital"}</small><strong>{money(result.stressedTotal)}</strong></div><div><small>{ru?"Изменение":"Impact"}</small><strong>{money(result.impact)}</strong><small>{result.changePct.toFixed(2)}%</small></div><div><small>{ru?"Наибольшая доля":"Largest weight"}</small><strong>{result.largestWeightPct.toFixed(1)}%</strong></div></div>
    <dl className="pcc-capital-allocation">{result.rows.map(r=><div key={r.asset}><dt>{r.asset} · {r.weight.toFixed(1)}%</dt><dd>{money(r.impact)}</dd></div>)}</dl>
   </>}
  </>}
  <small>{ru?"Без плеча, комиссий, корреляций и вероятностей. Данные не записываются и не добавляются к Paper или Live.":"No leverage, fees, correlations or probabilities. Not persisted or added to Paper or Live."}</small>
 </section>;
}
