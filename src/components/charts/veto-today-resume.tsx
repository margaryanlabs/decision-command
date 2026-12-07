import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {readTodayResume,saveTodayResume,clearTodayResume,todayResumeKey,type TodayResume} from "@/domain/veto-today-resume";

export function VetoSaveTodayResume({owner,symbol,interval,ru}:{owner:string;symbol:string;interval:string;ru:boolean}){
 const scope=JSON.stringify([owner,symbol,interval]);
 const current=useRef<string|null>(null);
 const generation=useRef(0);
 const [status,setStatus]=useState<"idle"|"busy"|"saved"|"failed">("idle");
 useLayoutEffect(()=>{
  current.current=scope;generation.current++;setStatus("idle");
  return()=>{current.current=null;generation.current++;};
 },[scope]);
 useEffect(()=>{
  const sub=vetoChartsSupabase()?.auth.onAuthStateChange(()=>{
   generation.current++;setStatus("idle");
  });
  return()=>sub?.data.subscription.unsubscribe();
 },[]);
 async function save(){
  if(status==="busy"||current.current!==scope)return;
  const request=++generation.current;
  setStatus("busy");
  try{
   const verified=await vetoChartsSupabase()?.auth.getUser();
   if(current.current!==scope||generation.current!==request)return;
   if(!verified||verified.error||verified.data.user?.id!==owner){setStatus("failed");return;}
   setStatus(saveTodayResume(window.localStorage,owner,symbol,interval,Date.now())?"saved":"failed");
  }catch{if(current.current===scope&&generation.current===request)setStatus("failed");}
 }
 return <div data-veto-today-save>
  <button className="vcd-section-action" type="button" disabled={status==="busy"} onClick={()=>void save()}>{ru?"Сохранить график для Today":"Save chart for Today"}</button>
  <small role="status">{status==="saved"?(ru?"Сохранено в этом браузере":"Saved in this browser"):status==="failed"?(ru?"Сохранение не подтверждено":"Save not confirmed"):(ru?"Только инструмент и интервал · 30 дней":"Instrument and interval only · 30 days")}</small>
 </div>;
}

export function useTodayResume(owner:string|null){
 const [snapshot,setSnapshot]=useState<{owner:string;value:TodayResume|null}|null>(null);
 useEffect(()=>{
  if(!owner){setSnapshot(null);return;}
  const refresh=()=>{try{setSnapshot({owner,value:readTodayResume(window.localStorage,owner,Date.now())});}catch{setSnapshot({owner,value:null});}};
  const changed=(event:StorageEvent)=>{if(event.key===null||event.key===todayResumeKey(owner))refresh();};
  refresh();window.addEventListener("storage",changed);window.addEventListener("focus",refresh);
  return()=>{window.removeEventListener("storage",changed);window.removeEventListener("focus",refresh);};
 },[owner]);
 const value=owner&&snapshot?.owner===owner?snapshot.value:null;
 function clear(){
  if(!owner)return false;
  try{if(!clearTodayResume(window.localStorage,owner))return false;setSnapshot({owner,value:null});return true;}catch{return false;}
 }
 return {value,clear};
}
