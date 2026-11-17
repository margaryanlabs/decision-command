/**
 * Paid Charts membership status / read-only history / explicit end-of-term
 * cancellation. No paid badge is granted based on browser state.
 */
import {useCallback,useEffect,useState} from "react";
import {ArrowRight,CalendarClock,CheckCircle2,ShieldCheck,LockKeyhole} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {readVerifiedChartsBillingSnapshot,
 type VerifiedChartsBillingSnapshot} from "@/domain/veto-charts-billing-readout";
import {parseChartsCheckoutAvailability,verifiedChartsRenewalHref,
 type EnabledChartsCheckoutPlan} from "@/domain/veto-charts-billing-availability";
import "./veto-charts-billing-dashboard.css";
type OwnerProps={userId:string;locale:"ru"|"en"};
type Snapshot=VerifiedChartsBillingSnapshot|{ok:true;ready:false};
function formatDate(value:string,locale:"ru"|"en"){
 const date=new Date(value);
 return Number.isFinite(date.getTime())
  ?new Intl.DateTimeFormat(locale==="ru"?"ru-RU":"en-US",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(date)+" UTC"
  :value;
}
export function VetoChartsBillingDashboard({userId,locale}:OwnerProps){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [error,setError]=useState(false);
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [availablePlans,setAvailablePlans]=useState<ReadonlyArray<EnabledChartsCheckoutPlan>>([]);
 const ru=locale==="ru";
 const fetchMembership=useCallback(async()=>{
  const client=vetoChartsSupabase();if(!client)throw Error("AUTH_NOT_CONFIGURED");
  const {data}=await client.auth.getSession();
  if(!data.session||data.session.user.id!==userId)throw Error("SESSION_CHANGED");
  const response=await fetch("/api/vc-billing/membership",{cache:"no-store",
   headers:{Authorization:"Bearer "+data.session.access_token}});
  if(!response.ok)throw Error("MEMBERSHIP_SERVER_UNAVAILABLE");
  const body=await response.json() as unknown;
  if(!body||typeof body!=="object"||Array.isArray(body))throw Error("MEMBERSHIP_UNVERIFIED");
  const raw=body as Record<string,unknown>;
  if(raw["ok"]!==true)throw Error("MEMBERSHIP_UNVERIFIED");
  // The server can truthfully report unavailable verification without
  // declaring the user's previous paid access revoked or FREE.
  if(raw["ready"]===false)return {ok:true,ready:false} as const;
  const verified=readVerifiedChartsBillingSnapshot(body);
  if(!verified)throw Error("MEMBERSHIP_READOUT_INVALID");
  return verified;
 },[userId]);
 useEffect(()=>{
  let alive=true;setSnapshot(null);setError(false);setLoading(true);
  void fetchMembership().then(x=>{if(alive&&x)setSnapshot(x);})
   .catch(()=>{if(alive)setError(true);})
   .finally(()=>{if(alive)setLoading(false);});
  return()=>{alive=false;};
 },[fetchMembership]);
 useEffect(()=>{
  let alive=true;
  void fetch("/api/vc-billing/availability",{cache:"no-store"})
   .then(async response=>response.ok?await response.json() as unknown:null)
   .then(result=>{if(alive)setAvailablePlans(parseChartsCheckoutAvailability(result));})
   .catch(()=>{if(alive)setAvailablePlans([]);});
  return()=>{alive=false;};
 },[]);
 if(!snapshot?.ready)return <section className="vc-paid" aria-label={ru?"Проверка подписки":"Membership verification"}>
  <div className="vc-paid-top">
   <span><ShieldCheck size={16}/> VETO / MEMBERSHIP</span>
   <strong>{loading?(ru?"ПРОВЕРКА":"CHECKING"):(ru?"НЕ ПОДТВЕРЖДЕНО":"UNVERIFIED")}</strong>
  </div>
  <p className="vc-paid-message" role="status">{loading
   ?(ru?"Получаем подтверждённый статус подписки…":"Checking your verified membership status…")
   :(ru?"Сервер не может подтвердить статус подписки. Это не означает потерю оплаченного доступа."
       :"Membership verification is temporarily unavailable. This does not mean your paid access was revoked.")}</p>
  {error?<p className="vc-paid-message" role="alert">
   {ru?"Попробуйте войти снова или обновить страницу.":"Please sign in again or refresh the page."}
  </p>:null}
 </section>;
 const m=snapshot.membership;
 const active=snapshot.active&&m;
 const days=m?Math.ceil((Date.parse(m.activeUntil)-Date.now())/86400_000):0;
 const renewalHref=verifiedChartsRenewalHref(m?.tier,m?.cycle,availablePlans);
 const renewalAvailable=!!active&&m?.status!=="legacy"&&
  !!snapshot.paymentsReady&&renewalHref!==null&&days<=7&&!m?.cancelAtPeriodEnd;
 // Do not downgrade a Research or legacy member through a generic pricing CTA.
 const chooseAvailable=!!snapshot.paymentsReady&&(!active||renewalAvailable)&&
  m?.tier!=="RESEARCH"&&availablePlans.length>0;
 const latest=snapshot.orders.filter(x=>x.status==="finished"&&x.completed_at)
   .sort((a,b)=>Date.parse(b.completed_at??"")-Date.parse(a.completed_at??""))[0];
 const welcome=!!latest&&Date.now()-Date.parse(latest.completed_at!)<7*86400_000;
 async function cancel(){
  if(busy||!m)return;
  setBusy(true);setError(false);
  try{
   const client=vetoChartsSupabase();
   const {data}=await client!.auth.getSession();
   if(!data.session||data.session.user.id!==userId)throw Error("SESSION_CHANGED");
   const response=await fetch("/api/vc-billing/membership",{
    method:"POST",cache:"no-store",
    headers:{Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},
    body:JSON.stringify({action:"cancel_at_period_end"}),
   });
   if(!response.ok)throw Error("CANCELLATION_FAILED");
   const cancelled=await response.json() as {ok?:boolean};
   if(cancelled.ok!==true)throw Error("CANCELLATION_NOT_CONFIRMED");
   const next=await fetchMembership();
   if(next)setSnapshot(next);
  }catch{setError(true);}
  finally{setBusy(false);}
 }
 return <section className="vc-paid" aria-label={ru?"Оплаченная подписка":"Paid membership"}>
  <div className="vc-paid-top">
   <span><ShieldCheck size={16}/> VETO / VERIFIED MEMBERSHIP</span>
   <strong>{active?m!.tier:"FREE"}</strong>
  </div>
  {welcome&&active?<div className="vc-paid-welcome" role="status">
   <CheckCircle2 size={20}/><span>{ru
    ?"Оплата подтверждена. Добро пожаловать на новый уровень VETO Charts."
    :"Payment verified. Welcome to your next level of VETO Charts."}</span>
  </div>:null}
  {active?<div className="vc-paid-period">
   <div><small>{ru?"ТАРИФ":"MEMBERSHIP"}</small><strong>{m!.tier}</strong></div>
   <div><small>{ru?"ОПЛАЧЕНО ДО":"PAID THROUGH"}</small><strong>{formatDate(m!.activeUntil,locale)}</strong></div>
   <div><small>{ru?"ОПЛАТА":"CHARGING"}</small><strong>{m?.status==="legacy"?(ru?"Особый доступ":"Existing grant"):(ru?"Вручную":"Manual")}</strong></div>
  </div>:<div className="vc-paid-inactive">
   <LockKeyhole size={18}/>{ru?"Нет активной оплаченной подписки.":"No active paid membership."}
  </div>}
  <p className="vc-paid-message">{ru
    ?"Разовая оплата за выбранный период. Автоматических списаний нет."
    :"One-time payment per period. No automatic charges."}</p>
  {m?.cancelAtPeriodEnd?<p className="vc-paid-message">
   {ru?"Продление отключено. Доступ сохраняется до окончания оплаченного периода.":
    "Renewal preference cancelled. Access remains until the end of your paid period."}
  </p>:null}
  <div className="vc-paid-actions">
   {renewalAvailable&&renewalHref?<a href={renewalHref}>
     <CalendarClock size={15}/>{ru?"Продлить этот тариф":"Renew this membership"}<ArrowRight size={15}/>
    </a>:null}
    {!active&&chooseAvailable?<a href="/pricing">
     <CalendarClock size={15}/>{ru?"Выбрать доступный тариф":"Choose an available plan"}<ArrowRight size={15}/>
    </a>:null}
   {active&&m!.status!=="legacy"&&!m!.cancelAtPeriodEnd?<button type="button" onClick={()=>void cancel()} disabled={busy}>
    {ru?"Завершить доступ по окончании оплаченного периода":"End at paid period expiration"}</button>:null}
  </div>
  {!snapshot.paymentsReady?<p role="status" className="vc-paid-message">
   {ru?"Новые платежи временно недоступны. Подтверждённая подписка действует до указанной даты."
      :"New payments are currently unavailable. A verified membership remains valid through its listed date."}
  </p>:null}
  {snapshot.notifications.length>0?<div className="vc-paid-history" aria-label={ru?"Уведомления по оплате":"Billing notices"}>
   <h3>{ru?"СОБЫТИЯ ПОДПИСКИ":"MEMBERSHIP EVENTS"}</h3>
   {snapshot.notifications.slice(0,3).map(event=><div key={event.id}>
    <span>{event.kind==="payment_refunded"
      ?(ru?"Возврат платежа":"Payment refunded")
      :event.kind==="payment_confirmed"||event.kind==="payment_finished"
       ?(ru?"Платёж подтверждён":"Payment confirmed")
       :(ru?"Событие подписки — статус не определён":"Membership event — status unverified")}
     <small>{formatDate(event.created_at,locale)}</small></span>
    <small className="vc-paid-history-status">{event.kind==="payment_refunded"?"REFUND":
      event.kind==="payment_confirmed"||event.kind==="payment_finished"?"VERIFIED":"EVENT"}</small>
   </div>)}
  </div>:null}
  {snapshot.orders.length>0?<div className="vc-paid-history">
   <h3>{ru?"ИСТОРИЯ ЗАКАЗОВ":"ORDER HISTORY"}</h3>
   {snapshot.orders.slice(0,5).map(o=><div key={o.order_id}>
    <span>{o.plan_code} · {o.billing_cycle} <small>{formatDate(o.created_at,locale)}</small></span>
    <strong>{"$"+(o.price_usd_cents/100).toFixed(2)}</strong>
    <small className="vc-paid-history-status">{o.status.toUpperCase()}</small>
   </div>)}
   <p>{ru?"Квитанция и подтверждение блокчейна — в истории NOWPayments; здесь указан внутренний заказ VETO.":"Blockchain receipts are held by NOWPayments; this is your VETO order record."}</p>
  </div>:null}
  {error?<p role="alert" className="vc-paid-message">{ru?"Статус временно недоступен. Доступ не изменён.":"Billing status is temporarily unavailable. Your access is unchanged."}</p>:null}
 </section>;
}
