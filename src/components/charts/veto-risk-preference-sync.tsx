import {useEffect,useRef,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {withPccReadDeadline} from "@/domain/veto-pcc-read-deadline";
import {decodeRiskPreferenceSnapshot,riskPreferencesFromFields,riskPreferenceWrite,type RiskPreferenceSnapshot,type RiskPreferences} from "@/domain/veto-pcc-risk-preferences";

export function VetoRiskPreferenceSync({ownerId,ru,values,onRestore}:{ownerId:string;ru:boolean;values:Record<string,string>;onRestore:(limits:RiskPreferences)=>void}){
 const [snapshot,setSnapshot]=useState<RiskPreferenceSnapshot|null>(null),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState(""),[confirm,setConfirm]=useState(false);
 const current=useRef<AbortController|null>(null);
 const client=vetoChartsSupabase(),draft=riskPreferencesFromFields(values);
 const tr=(r:string,en:string)=>ru?r:en;
 useEffect(()=>{
  const sub=client?.auth.onAuthStateChange((event,session)=>{
   if(event==="INITIAL_SESSION"||(event!=="SIGNED_OUT"&&session?.user.id===ownerId))return;
   current.current?.abort();current.current=null;setSnapshot(null);setLoaded(false);setBusy(false);setMessage("");setConfirm(false);
  });
  return()=>{current.current?.abort();current.current=null;sub?.data.subscription.unsubscribe();};
 },[client,ownerId]);
 async function act(action:"read"|"save"|"delete"|"restore"){
  if(!client||current.current||busy||(action!=="read"&&!loaded)||(action==="save"&&!draft)||(action==="delete"&&(!confirm||!snapshot))||(action==="restore"&&!snapshot))return;
  const c=new AbortController();current.current=c;setBusy(true);setMessage("");setConfirm(false);
  const active=()=>current.current===c&&!c.signal.aborted;
  async function owner(){
   const r=await withPccReadDeadline(()=>client!.auth.getUser(),12000,c.signal);
   if(!active()||r.error||r.data.user?.id!==ownerId)throw Error("OWNER_CHANGED");
  }
  try{
   await owner();
   const read=()=>client.from("vc_personal_risk_preferences").select("user_id,revision,limits").eq("user_id",ownerId);
   if(action==="read"||action==="restore"){
    const r=await withPccReadDeadline(signal=>read().abortSignal(signal).maybeSingle(),12000,c.signal);
    if(r.error)throw Error("UNAVAILABLE");
    const next=r.data===null?null:decodeRiskPreferenceSnapshot(r.data,ownerId);
    if(r.data!==null&&!next)throw Error("INVALID");
    await owner();
    setSnapshot(next);setLoaded(true);
    if(action==="restore"){
     // Do not silently restore a different revision than the one displayed.
     if(!next||next.revision!==snapshot?.revision){setMessage(tr("Облачная версия изменилась. Проверьте и повторите восстановление.","Cloud version changed. Review and restore again."));return;}
     onRestore(next.limits);setMessage(tr("Пять лимитов восстановлены. Баланс и сценарий не изменены.","Five limits restored. Balance and scenario unchanged."));
    }
   }else if(action==="save"){
    const next=riskPreferenceWrite(draft,ownerId,crypto.randomUUID());
    if(!next)throw Error("INVALID");
    const r=await withPccReadDeadline(signal=>(snapshot
      ?client.from("vc_personal_risk_preferences").update({limits:next.limits,revision:next.revision}).eq("user_id",ownerId).eq("revision",snapshot.revision)
      :client.from("vc_personal_risk_preferences").insert(next))
      .select("user_id,revision,limits").abortSignal(signal).maybeSingle(),12000,c.signal);
    if(r.error||!r.data)throw Error("CONFLICT_OR_UNAVAILABLE");
    const saved=decodeRiskPreferenceSnapshot(r.data,ownerId);
    if(!saved||saved.revision!==next.revision||JSON.stringify(saved.limits)!==JSON.stringify(next.limits))throw Error("UNCONFIRMED");
    await owner();setSnapshot(saved);setMessage(tr("Лимиты сохранены.","Limits saved."));
   }else if(snapshot){
    const r=await withPccReadDeadline(signal=>client.from("vc_personal_risk_preferences").delete().eq("user_id",ownerId).eq("revision",snapshot.revision).select("user_id,revision,limits").abortSignal(signal).maybeSingle(),12000,c.signal);
    if(r.error||decodeRiskPreferenceSnapshot(r.data,ownerId)?.revision!==snapshot.revision)throw Error("CONFLICT_OR_UNAVAILABLE");
    await owner();setSnapshot(null);setMessage(tr("Облачная копия удалена. Поля устройства не изменены.","Cloud copy deleted. Device fields unchanged."));
   }
  }catch{
   if(active()){setSnapshot(null);setLoaded(false);setMessage(tr("Хранилище недоступно или версия изменилась. Обновите облачную копию; автоматической перезаписи нет.","Storage unavailable or revision changed. Refresh cloud copy; no automatic overwrite."));}
  }finally{if(active()){current.current=null;setBusy(false);}}
 }
 return <details className="pcc-risk-sync" data-pcc-risk-sync>
  <summary>{tr("Облачная копия пяти лимитов","Cloud copy of five limits")}</summary>
  <p>{tr("Сохраняются только пять настроек риска, не баланс, позиции или сценарий. Не серверное ограничение торговли.","Only five risk preferences are saved, not balances, positions or scenario. Not a server-enforced trading limit.")}</p>
  <p>{loaded?(snapshot?tr("Копия найдена","Copy found"):tr("Копии нет","No copy")):tr("Копия не проверена","Copy not checked")}</p>
  {snapshot&&<dl className="pcc-capital-allocation">{Object.entries(snapshot.limits).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
  <div className="vi-actions">
   <button className="vi-action" type="button" disabled={busy} onClick={()=>void act("read")}>{tr("Проверить облако","Check cloud")}</button>
   <button className="vi-action" type="button" disabled={busy||!loaded||!draft} onClick={()=>void act("save")}>{tr("Сохранить лимиты","Save limits")}</button>
   <button className="vi-action" type="button" disabled={busy||!loaded||!snapshot} onClick={()=>void act("restore")}>{tr("Восстановить лимиты","Restore limits")}</button>
   <button className="vi-action" type="button" disabled={busy||!loaded||!snapshot} onClick={()=>{if(confirm)void act("delete");else setConfirm(true);}}>{confirm?tr("Подтвердить удаление","Confirm delete"):tr("Удалить копию","Delete copy")}</button>
   {confirm&&<button type="button" className="vi-action" onClick={()=>setConfirm(false)}>{tr("Отмена","Cancel")}</button>}
  </div>
  {message&&<p role="status">{message}</p>}
 </details>;
}
