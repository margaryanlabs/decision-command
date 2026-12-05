import {useEffect,useState} from "react";
import {readWalletView,UHI_MODE_PREVIEW,UHI_DEPTH_PREVIEW} from "@/domain/veto-uhi-wallet-view";
import type {WalletView} from "@/domain/veto-uhi-wallet";
import {VetoUhiMembership,VetoUhiPackPreview} from "./veto-uhi-membership";

type WalletState={status:"idle"|"loading"|"closed"|"unavailable"}|{status:"received";view:WalletView};
const proposedPlans=[["FREE",0,50],["PLUS",19,3000],["PRO",49,9000],["RESEARCH",199,35000]] as const;

/** Explicitly opt-in preview. Read only; never selects an unadmitted model or opens checkout. */
export function VetoUhiCommercialPanel({ru,accessToken}:{ru:boolean;accessToken:string}){
 const tr=(en:string,rus:string)=>ru?rus:en;
 const [open,setOpen]=useState(false),[revision,setRevision]=useState(0);
 const [state,setState]=useState<WalletState>({status:"idle"});
 useEffect(()=>{
  if(!open)return;
  const controller=new AbortController();
  let active=true;
  setState({status:"loading"});
  const deadline=setTimeout(()=>{
   if(active){controller.abort();setState({status:"unavailable"});}
  },10000);
  void (async()=>{
   try{
    const response=await fetch("/api/veto-synapse",{method:"POST",cache:"no-store",signal:controller.signal,
     headers:{Authorization:"Bearer "+accessToken,"Content-Type":"application/json"},
     body:JSON.stringify({action:"uhi_wallet",payload:{}})});
    if(!active||controller.signal.aborted)return;
    if(response.status===404){setState({status:"closed"});return;}
    if(!response.ok)throw Error("WALLET_UNAVAILABLE");
    const view=readWalletView(await response.json());
    if(!view)throw Error("INVALID_WALLET");
    if(active&&!controller.signal.aborted)setState({status:"received",view});
   }catch{if(active&&!controller.signal.aborted)setState({status:"unavailable"});}
   finally{clearTimeout(deadline);}
  })();
  return()=>{active=false;clearTimeout(deadline);controller.abort();};
 },[open,revision,accessToken]);
 const number=(n:number)=>new Intl.NumberFormat(ru?"ru":"en").format(n);
 const view=state.status==="received"?state.view:null;
 return <section className="vai-uhi-panel" aria-label={tr("Intelligence and credits preview","Интеллект и кредиты — предварительная версия")}>
  <button type="button" className="vai-uhi-toggle" aria-expanded={open} onClick={()=>{setState({status:"idle"});setOpen(v=>!v);}}>
   <span><strong>VETO Intelligence</strong><small>{tr("Native research active when available · hybrid not open","Собственные исследования при доступности · гибрид закрыт")}</small></span>
   <span aria-hidden="true">{open?"−":"+"}</span>
  </button>
  {open&&<div className="vai-uhi-body">
   <div className="vai-uhi-wallet-head"><strong>VETO Credits</strong><button type="button" disabled={state.status==="loading"} onClick={()=>{setState({status:"loading"});setRevision(n=>n+1);}}>{tr("Refresh","Обновить")}</button></div>
   <div role="status" aria-live="polite">
    {state.status==="loading"||state.status==="idle"?<small>{tr("Checking balance…","Проверяем баланс…")}</small>:
    state.status==="closed"?<small>{tr("Credit wallet not open yet.","Кредитный кошелёк пока закрыт.")}</small>:
    state.status==="unavailable"?<small>{tr("Balance could not be verified. No estimate shown.","Баланс не подтверждён. Оценка не показывается.")}</small>:
    view?.state==="NOT_INITIALIZED"?<small>{tr("Wallet not initialized. No credits granted.","Кошелёк не инициализирован. Начисления не подтверждены.")}</small>:
    view?.state==="READY"?<div className="vai-uhi-balances"><div><small>{tr("Available","Доступно")}</small><strong>{number(view.available)}</strong></div><div><small>{tr("Reserved","Зарезервировано")}</small><strong>{number(view.held)}</strong></div></div>:null}
   </div>
   <small>{tr("Read-only. Paid AI execution is not enabled.","Только чтение. Платные вычисления AI не активированы.")}</small>
   <VetoUhiMembership ru={ru} accessToken={accessToken} revision={revision}/>
   <fieldset disabled className="vai-uhi-modes"><legend>{tr("Intelligence family — not activated","Семейство интеллекта — не активировано")}</legend>
    <label>{tr("Model","Модель")}<select defaultValue="" aria-label={tr("Planned model","Планируемая модель")}><option value="">{tr("Not available","Недоступно")}</option>{UHI_MODE_PREVIEW.map(m=><option key={m}>{m}</option>)}</select></label>
    <label>{tr("Reasoning","Рассуждение")}<select defaultValue="" aria-label={tr("Planned reasoning depth","Планируемая глубина")}><option value="">{tr("Not available","Недоступно")}</option>{UHI_DEPTH_PREVIEW.map(m=><option key={m}>{m}</option>)}</select></label>
   </fieldset>
   <details className="vai-uhi-plans"><summary>{tr("Proposed AI plans","Планируемые тарифы AI")}</summary>
    <small>{tr("Indicative launch terms only. Not your current subscription or a checkout offer.","Предварительные условия запуска. Не ваша текущая подписка и не предложение об оплате.")}</small>
    <div className="vai-uhi-plan-grid">{proposedPlans.map(([name,price,credits])=><div key={name}><strong>{name}</strong><span>${price}<small>/{tr("mo","мес")}</small></span><small>{number(credits)} {tr("credits / month","кредитов / мес")}</small></div>)}</div>
   </details>
   <VetoUhiPackPreview ru={ru}/>
  </div>}
 </section>;
}
