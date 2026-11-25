import {useEffect,useState} from "react";
import {ArrowUpRight,ShieldCheck,X} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {chartMembershipDisplay,chartMembershipOffer,chartRegistrationHref,type ChartMembershipDisplay} from "@/domain/chart-membership-presentation";
import {chartsPriceUsd} from "@/domain/veto-charts-commerce";
import "./veto-chart-membership-entry.css";

export function VetoChartMembershipEntry({ru,ownerId,symbol,interval,existingOnly}:{
 ru:boolean;ownerId:string|null;symbol:string;interval:string;existingOnly:boolean;
}){
 const [snapshot,setSnapshot]=useState<{owner:string;state:ChartMembershipDisplay}|null>(null);
 const [dismissed,setDismissed]=useState<string|null>(null);
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  if(!ownerId)return;
  const client=vetoChartsSupabase();
  if(!client){setSnapshot({owner:ownerId,state:"unavailable"});return;}
  let alive=true;const abort=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  setSnapshot(null);
  const read=async()=>{
   try{
    const {data,error}=await client.auth.getSession();
    if(!alive)return;
    if(error||data.session?.user.id!==ownerId)throw Error("OWNER_MISMATCH");
    const controller=new AbortController();
    const stop=()=>controller.abort();
    abort.signal.addEventListener("abort",stop,{once:true});
    const deadline=setTimeout(stop,8000);
    try{
     const response=await fetch("/api/vc-billing/membership",{cache:"no-store",signal:controller.signal,headers:{Authorization:"Bearer "+data.session.access_token}});
     const body=response.ok?await response.json():null;
     if(alive)setSnapshot({owner:ownerId,state:chartMembershipDisplay(body)});
    }finally{clearTimeout(deadline);abort.signal.removeEventListener("abort",stop);}
   }catch{if(alive)setSnapshot({owner:ownerId,state:"unavailable"});}
   finally{if(alive)timer=setTimeout(()=>void read(),60000);}
  };
  const refresh=()=>{if(!document.hidden)setRevision(v=>v+1);};
  void read();window.addEventListener("focus",refresh);
  return()=>{alive=false;abort.abort();clearTimeout(timer);window.removeEventListener("focus",refresh);};
 },[ownerId,revision]);
 const state:ChartMembershipDisplay=ownerId?(snapshot?.owner===ownerId?snapshot.state:"checking"):"guest";
 const offer=chartMembershipOffer(state);
 if(!offer||dismissed===(ownerId??"guest")+":"+state)return null;
 const register=offer==="register";
 return <aside className="vcp-membership-entry" aria-label={ru?"Возможности аккаунта":"Membership options"}>
  <ShieldCheck size={19} aria-hidden="true"/>
  <div className="vcp-membership-copy">
   <strong>{register?(ru?"Ваше рабочее пространство VETO":"Your VETO workspace"):offer==="PLUS"?"VETO Plus · $"+chartsPriceUsd("PLUS","monthly")+(ru?" / мес.":" / month"):"VETO Pro · $"+chartsPriceUsd("PRO","monthly")+(ru?" / мес.":" / month")}</strong>
   <small>{register?(ru?"Войдите, чтобы использовать персональные инструменты. График остаётся доступным.":"Sign in for personal tools. The chart remains available."):offer==="PLUS"?(ru?"Личный журнал, сохранённые лимиты риска и базовые алерты.":"Private journal, saved risk budgets and basic alerts."):(ru?"Серверные исследования, память решений и расширенный Paper Bot.":"Server research, decision memory and advanced Paper Bot.")}</small>
  </div>
  <a href={register?chartRegistrationHref(symbol,interval,existingOnly):"/pricing"}>
    {register?(existingOnly?(ru?"Войти":"Sign in"):(ru?"Создать аккаунт":"Create account")):(ru?"Сравнить тарифы":"Compare plans")}<ArrowUpRight size={14}/>
  </a>
  <button type="button" aria-label={ru?"Скрыть предложение":"Dismiss offer"} onClick={()=>setDismissed((ownerId??"guest")+":"+state)}><X size={16}/></button>
 </aside>;
}
