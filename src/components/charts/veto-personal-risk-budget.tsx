import {useEffect,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {reviewPersonalRiskBudget,type RiskBudgetInput} from "@/domain/veto-pcc-risk-budget";
import {VetoRiskPreferenceSync} from "./veto-risk-preference-sync";
type Field=Exclude<keyof RiskBudgetInput,"side">;
const fields:readonly [Field,string,string][]=[
 ["equity","Текущий капитал USD","Current equity USD"],["dayStart","Капитал на начало дня USD","Day-start equity USD"],["peak","Исторический максимум USD","Equity high water USD"],
 ["reservedRisk","Резерв риска открытых позиций USD","Reserved open risk USD"],["grossNotional","Текущий общий номинал USD","Existing gross notional USD"],["symbolNotional","Номинал выбранного актива USD","Existing asset notional USD"],
 ["positionLimitPct","Риск позиции %","Position risk %"],["dailyLimitPct","Дневной лимит %","Daily loss limit %"],["drawdownLimitPct","Лимит просадки %","Drawdown limit %"],["concentrationLimitPct","Лимит номинала актива / капитал %","Asset notional / equity cap %"],["grossLimitMultiple","Общий номинал / капитал ×","Gross notional / equity cap ×"],
 ["entry","Цена входа","Entry price"],["stop","Цена стопа","Stop price"],["notional","Новый номинал USD","Proposed notional USD"],["costPct","Допущение издержек %","Assumed costs %"],
];
const empty=()=>Object.fromEntries(fields.map(([k])=>[k,""])) as Record<Field,string>;
const labels={position:["Риск позиции","Position risk"],daily:["Дневной бюджет","Daily budget"],drawdown:["Бюджет просадки","Drawdown budget"],concentration:["Концентрация","Concentration"],gross:["Общий номинал","Gross notional"]} as const;
export function VetoPersonalRiskBudget({ownerId,ru}:{ownerId:string;ru:boolean}){
 const [values,setValues]=useState(empty),[side,setSide]=useState<"LONG"|"SHORT">("LONG"),[allowed,setAllowed]=useState(false);
 useEffect(()=>{
  let active=true,version=0;
  const client=vetoChartsSupabase();
  const verify=async()=>{const v=++version;try{const r=await client?.auth.getUser();if(active&&v===version)setAllowed(!r?.error&&r?.data.user?.id===ownerId);}catch{if(active&&v===version)setAllowed(false);}};
  const sub=client?.auth.onAuthStateChange((event,session)=>{if(event==="INITIAL_SESSION")return;if(event==="SIGNED_OUT"||session?.user.id!==ownerId){version++;setAllowed(false);setValues(empty());setSide("LONG");}});
  void verify();return()=>{active=false;version++;sub?.data.subscription.unsubscribe();};
 },[ownerId]);
 const complete=fields.every(([k])=>/^\d+(?:\.\d{1,9})?$/.test(values[k].trim()));
 const result=allowed&&complete?reviewPersonalRiskBudget({...Object.fromEntries(fields.map(([k])=>[k,Number(values[k])])),side} as RiskBudgetInput):null;
 const money=(n:number)=>new Intl.NumberFormat(ru?"ru-RU":"en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
 return <section className="vi-panel pcc-risk-budget" data-pcc-personal-risk-budget>
  <h3>{ru?"Персональный бюджет риска · модель":"Personal risk budget · model"}</h3>
  <p>{ru?"Укажите собственные лимиты и согласованный снимок одного счёта. Предполагается отсутствие вводов и выводов капитала. Номиналы и резерв риска — абсолютные значения без взаимозачёта. Не серверный лимит и не допуск к сделке.":"Enter your limits and a consistent snapshot of one account. Assumes no deposits or withdrawals. Notionals and reserved risk are gross, without netting. Not a server-enforced limit or trade approval."}</p>
  {!allowed?<p role="status">{ru?"Требуется подтверждённая сессия.":"Verified session required."}</p>:<>
   <label>{ru?"Направление":"Side"}<select value={side} onChange={e=>setSide(e.target.value==="SHORT"?"SHORT":"LONG")}><option>LONG</option><option>SHORT</option></select></label>
   <div className="pcc-risk-fields">{fields.map(([k,r,en])=><label key={k}>{ru?r:en}<input inputMode="decimal" value={values[k]} maxLength={22} placeholder="—" onChange={e=>setValues(old=>({...old,[k]:e.target.value}))}/></label>)}</div>
   <VetoRiskPreferenceSync key={ownerId} ownerId={ownerId} ru={ru} values={values} onRestore={limits=>setValues(old=>({...old,...Object.fromEntries(Object.entries(limits).map(([k,v])=>[k,String(v)]))}))}/>
   <button type="button" className="vi-action" onClick={()=>{setValues(empty());setSide("LONG");}}>{ru?"Очистить":"Clear"}</button>
   {!result?<p role="status">{ru?"Заполните все поля корректными значениями, включая явные нули там, где риска или издержек нет.":"Enter valid values for every field, including explicit zeros where risk or costs are absent."}</p>:<div aria-live="polite">
    <strong>{result.state==="LIMIT_EXCEEDED"?(ru?"Лимит превышен · WAIT":"Limit exceeded · WAIT"):(ru?"В пределах модели · требуется проверка":"Within model limits · review required")}</strong>
    <div className="pcc-brief-metrics"><div><small>{ru?"Расчётный убыток":"Modeled loss"}</small><strong>{money(result.proposedLoss)}</strong></div><div><small>{ru?"Предел номинала в модели":"Model notional ceiling"}</small><strong>{money(result.ceiling)}</strong></div><div><small>{ru?"Остаток дневного риска":"Remaining daily risk"}</small><strong>{money(result.remainingDaily)}</strong></div><div><small>{ru?"Остаток бюджета просадки":"Remaining drawdown budget"}</small><strong>{money(result.remainingDrawdown)}</strong></div></div>
    <dl className="pcc-capital-allocation">{result.checks.map(c=><div key={c.key}><dt>{labels[c.key][ru?0:1]}</dt><dd>{c.exceeded?(ru?"Превышен":"Exceeded"):(ru?"В рамках модели":"Within model")}</dd></div>)}</dl>
    <p>{ru?"Номинал актива / капитал":"Asset notional / equity"}: {result.symbolExposurePct.toFixed(2)}% · {ru?"Общий номинал / капитал":"Gross notional / equity"}: {result.grossMultiple.toFixed(2)}×</p>
   </div>}
  </>}
  <small>{ru?"Снимок капитала и сценарий — только текущая сессия. Издержки — допущение; гэпы, ликвидация, funding и маржинальные правила не моделируются. Реальный Risk Firewall не вызван.":"Capital snapshot and scenario are session-only. Costs are assumptions; gaps, liquidation, funding and margin rules are not modeled. Live Risk Firewall not invoked."}</small>
 </section>;
}
