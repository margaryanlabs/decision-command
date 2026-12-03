import {useEffect,useState} from "react";
import {budgetView,proScenario} from "@/domain/veto-uhi-founder";
type View=ReturnType<typeof budgetView>;
type State={kind:"idle"|"loading"|"denied"|"unavailable"}|{kind:"received";budget:View;asOf:string};
export function VetoUhiFounderPanel({ru,accessToken}:{ru:boolean;accessToken:string}){
 const tr=(en:string,rus:string)=>ru?rus:en;
 const [open,setOpen]=useState(false),[revision,setRevision]=useState(0);
 const [state,setState]=useState<State>({kind:"idle"});
 const [count,setCount]=useState(300);
 useEffect(()=>{
  if(!open)return;
  let active=true;const controller=new AbortController();
  setState({kind:"loading"});
  const timeout=setTimeout(()=>{if(active){controller.abort();setState({kind:"unavailable"});}},10000);
  void (async()=>{try{
   const r=await fetch("/api/veto-synapse",{method:"POST",cache:"no-store",signal:controller.signal,
    headers:{Authorization:"Bearer "+accessToken,"Content-Type":"application/json"},
    body:JSON.stringify({action:"uhi_founder",payload:{}})});
   if(!active||controller.signal.aborted)return;
   if(r.status===404||r.status===401||r.status===403){setState({kind:"denied"});return;}
   if(!r.ok)throw Error("UNAVAILABLE");
   const v=await r.json();
   if(v?.version!=="uhi-founder-v1"||v.executionAuthority!==false||v.actualRevenue!==null||v.actualContribution!==null||v.retention!==null||typeof v.asOf!=="string"||!Number.isFinite(Date.parse(v.asOf)))throw Error("INVALID");
   const budget=v.budget===null?null:budgetView(v.budget);
   if(v.budget!==null&&!budget)throw Error("INVALID");
   if(active&&!controller.signal.aborted)setState({kind:"received",budget,asOf:v.asOf});
  }catch{if(active&&!controller.signal.aborted)setState({kind:"unavailable"});}
  finally{clearTimeout(timeout);}})();
  return()=>{active=false;clearTimeout(timeout);controller.abort();};
 },[open,revision,accessToken]);
 const money=(n:number)=>new Intl.NumberFormat(ru?"ru":"en",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n/1e6);
 const s=proScenario(count);
 return <section className="vai-uhi-founder" aria-label="VETO Founder Economy">
  <button type="button" aria-expanded={open} onClick={()=>{setState({kind:"idle"});setOpen(v=>!v);}}>VETO Founder Economy {open?"−":"+"}</button>
  {open&&<div className="vai-uhi-founder-body">
   <button type="button" disabled={state.kind==="loading"} onClick={()=>{setState({kind:"loading"});setRevision(n=>n+1);}}>{tr("Refresh","Обновить")}</button>
   {state.kind!=="received"?<p role="status">{state.kind==="denied"?tr("Founder access not available.","Доступ владельца закрыт."):state.kind==="unavailable"?tr("Report unavailable.","Отчёт недоступен."):tr("Checking access…","Проверяем доступ…")}</p>:<>
    <small>{tr("Internal ledger snapshot, not provider cash balance","Внутренний бюджет, не денежный баланс провайдера")} · {new Date(state.asOf).toLocaleString(ru?"ru":"en")}</small>
    {state.budget?<dl className="vai-uhi-founder-grid">
     <div><dt>{tr("Funded cap","Лимит бюджета")}</dt><dd>{money(state.budget.funded)}</dd></div>
     <div><dt>{tr("Confirmed cost","Учтённые расходы")}</dt><dd>{money(state.budget.spent)}</dd></div>
     <div><dt>{tr("Reserved","Резерв")}</dt><dd>{money(state.budget.held)}</dd></div>
     <div><dt>{tr("Remaining","Остаток лимита")}</dt><dd>{money(state.budget.remaining)}</dd></div>
     <div><dt>{tr("Unprotected capacity","Сверх защищённого резерва")}</dt><dd>{money(state.budget.unprotected)}</dd></div>
     <div><dt>{tr("Welcome allocation remaining","Остаток лимита Welcome")}</dt><dd>{money(state.budget.welcomeRemaining)}</dd></div>
     <div><dt>{tr("Unresolved attempts","Незавершённые попытки")}</dt><dd>{state.budget.uncertain}</dd></div>
     <div><dt>{tr("Overrun","Превышение")}</dt><dd>{money(state.budget.overrun)}</dd></div>
     <div><dt>{tr("Budget alert","Статус бюджета")}</dt><dd>{state.budget.alert}</dd></div>
     <div><dt>{tr("Ledger admission switch","Флаг допуска в базе")}</dt><dd>{state.budget.enabled?"ON":"OFF"}</dd></div>
    </dl>:<p role="status">{tr("Budget ledger unavailable or inconsistent. No amounts inferred.","Бюджет не подтверждён. Суммы не предполагаются.")}</p>}
    <h3>{tr("PRO scenario — forecast only","Сценарий PRO — только прогноз")}</h3>
    <label>{tr("Paying customers","Платящие клиенты")} <select value={count} onChange={e=>setCount(Number(e.target.value))}>{[100,300,400,613,1000].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
    <dl className="vai-uhi-founder-grid">
     <div><dt>{tr("Monthly revenue","Выручка за месяц")}</dt><dd>{money(s.revenue)}</dd></div>
     <div><dt>AI</dt><dd>{money(s.external)}</dd></div>
     <div><dt>{tr("Payment fees","Платёжные расходы")}</dt><dd>{money(s.payment)}</dd></div>
     <div><dt>{tr("Variable infrastructure","Переменная инфраструктура")}</dt><dd>{money(s.infra)}</dd></div>
     <div><dt>{tr("Contribution, not net profit","Маржинальный доход, не чистая прибыль")}</dt><dd>{money(s.contribution)}</dd></div>
     <div><dt>{tr("Contribution margin","Маржинальность")}</dt><dd>{s.margin===null?"—":(100*s.margin).toFixed(1)+"%"}</dd></div>
    </dl>
    <small>{tr("Assumptions per subscriber: $49, AI $9, payments $2.015, infrastructure $2. Fixed costs, taxes and acquisition excluded. Actual revenue, profit, churn and retention unavailable.","Допущения на подписчика: $49, AI $9, платежи $2.015, инфраструктура $2. Без постоянных расходов, налогов и привлечения. Фактическая выручка, прибыль, отток и удержание недоступны.")}</small>
   </>}
  </div>}
 </section>;
}
