import {useEffect,useState} from "react";
import {readChartsMembershipView,UHI_PACK_PREVIEW,type ChartsMembershipView} from "@/domain/veto-uhi-membership";
import {accountHref} from "@/domain/veto-charts-account-route";
type State={kind:"loading"|"unavailable"}|{kind:"received";view:ChartsMembershipView};

/** Mounted only in the expanded, actor-keyed commercial panel. No write actions. */
export function VetoUhiMembership({ru,accessToken,revision}:{ru:boolean;accessToken:string;revision:number}){
 const tr=(en:string,rus:string)=>ru?rus:en;
 const [state,setState]=useState<State>({kind:"loading"});
 useEffect(()=>{
  let alive=true;
  const controller=new AbortController();
  setState({kind:"loading"});
  const timer=setTimeout(()=>{if(alive){controller.abort();setState({kind:"unavailable"});}},10000);
  void (async()=>{try{
   const response=await fetch("/api/vc-billing/membership",{cache:"no-store",signal:controller.signal,
    headers:{Authorization:"Bearer "+accessToken}});
   if(!response.ok)throw Error("MEMBERSHIP_UNAVAILABLE");
   const view=readChartsMembershipView(await response.json(),Date.now());
   if(!view)throw Error("MEMBERSHIP_UNVERIFIED");
   if(alive&&!controller.signal.aborted)setState({kind:"received",view});
  }catch{if(alive&&!controller.signal.aborted)setState({kind:"unavailable"});}
  finally{clearTimeout(timer);}})();
  return()=>{alive=false;clearTimeout(timer);controller.abort();};
 },[accessToken,revision]);
 const v=state.kind==="received"?state.view:null;
 return <section className="vai-uhi-membership" aria-label={tr("Charts membership","Подписка Charts")}>
  <strong>{tr("Your Charts membership","Ваша подписка Charts")}</strong>
  <div role="status">
   {state.kind==="loading"?<small>{tr("Checking membership…","Проверяем подписку…")}</small>:
   !v?<small>{tr("Membership not verified.","Подписка не подтверждена.")}</small>:
   <div className="vai-uhi-member-term"><strong>{v.tier}</strong>
    {v.active&&<small>{tr("Active until","Действует до")} <time dateTime={v.activeUntil}>{new Date(v.activeUntil).toLocaleDateString(ru?"ru":"en")}</time>{v.cancelAtPeriodEnd?" · "+tr("Ends at period end","Без продления"):""}</small>}
   </div>}
  </div>
  <small>{tr("Charts membership does not confirm AI credits or model access.","Подписка Charts не подтверждает кредиты AI или доступ к моделям.")}</small>
  {import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true"&&<a href={accountHref("membership")}>{tr("Manage Charts membership","Управлять подпиской Charts")}</a>}
 </section>;
}
export function VetoUhiPackPreview({ru}:{ru:boolean}){
 const number=(n:number)=>new Intl.NumberFormat(ru?"ru":"en").format(n);
 return <details className="vai-uhi-plans"><summary>{ru?"Дополнительные кредиты — план":"Additional credits — proposed"}</summary>
  <small>{ru?"Предварительные пакеты. Покупка не открыта.":"Indicative packs. Purchases are not open."}</small>
  <div className="vai-uhi-plan-grid">{UHI_PACK_PREVIEW.map(([credits,cents])=><div key={credits}>
   <strong>{number(credits)}</strong><small>{ru?"кредитов":"credits"}</small><span>${(cents/100).toFixed(2)}</span>
  </div>)}</div>
 </details>;
}
