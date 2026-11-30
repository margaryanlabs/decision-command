/**
 * Paid Charts membership status / read-only history / explicit end-of-term
 * cancellation. No paid badge is granted based on browser state.
 */
import {useCallback,useEffect,useRef,useState} from "react";
import {ArrowRight,CalendarClock,CheckCircle2,ShieldCheck,LockKeyhole} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {readVerifiedChartsBillingSnapshot,
 type VerifiedChartsBillingSnapshot} from "@/domain/veto-charts-billing-readout";
import {readChartsInvoiceId,verifiedChartsRenewalHref} from "@/domain/veto-charts-billing-availability";
import {CHARTS_PAYMENT_SUPPORT} from "@/domain/veto-charts-commerce";
import "./veto-charts-billing-dashboard.css";
type OwnerProps={userId:string;locale:"ru"|"en"};
type Snapshot=VerifiedChartsBillingSnapshot|{ok:true;ready:false};
function formatDate(value:string,locale:"ru"|"en"){
 const date=new Date(value);
 return Number.isFinite(date.getTime())
  ?new Intl.DateTimeFormat(locale==="ru"?"ru-RU":"en-US",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(date)+" UTC"
  :value;
}
const invoiceLabels:Record<string,[string,string]>={
 waiting:["Ожидает оплаты","Awaiting payment"],
 confirming:["Подтверждается","Confirming"],
 confirmed:["Подтверждён перевод","Transfer confirmed"],
 sending:["Обработка","Processing"],
 partially_paid:["Частично оплачен","Partially paid"],
 finished:["Оплачен","Paid"],
 failed:["Ошибка оплаты","Payment failed"],
 expired:["Истёк","Expired"],
 refunded:["Возвращён","Refunded"],
 created:["Формируется","Preparing"],
};
export function VetoChartsBillingDashboard({userId,locale}:OwnerProps){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [snapshotOwner,setSnapshotOwner]=useState(userId);
 const [error,setError]=useState(false);
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [reload,setReload]=useState(0);
 const [showHistory,setShowHistory]=useState(false);
 const generation=useRef(0);
 const renewalLock=useRef(false);
 const requestOwner=useRef(userId);
 requestOwner.current=userId;
 const ru=locale==="ru";
 const fetchMembership=useCallback(async()=>{
  const client=vetoChartsSupabase();if(!client)throw Error("AUTH_NOT_CONFIGURED");
  const version=generation.current;
  const before=await client.auth.getUser();
  const {data,error:sessionError}=await client.auth.getSession();
  if(version!==generation.current||before.error||before.data.user?.id!==userId||sessionError||!data.session||data.session.user.id!==userId)throw Error("SESSION_CHANGED");
  const response=await fetch("/api/vc-billing/membership",{cache:"no-store",signal:AbortSignal.timeout(9000),
   headers:{Authorization:"Bearer "+data.session.access_token}});
  if(!response.ok)throw Error("MEMBERSHIP_SERVER_UNAVAILABLE");
  const body=await response.json() as unknown;
  const after=await client.auth.getUser();
  if(version!==generation.current||after.error||after.data.user?.id!==userId)throw Error("SESSION_CHANGED");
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
  let alive=true;const version=++generation.current;const current=()=>alive&&version===generation.current;
  renewalLock.current=false;setSnapshot(null);setError(false);setLoading(true);setShowHistory(false);setBusy(false);
  void fetchMembership().then(x=>{if(current()&&x){setSnapshot(x);setSnapshotOwner(userId);}})
   .catch(()=>{if(current())setError(true);})
   .finally(()=>{if(current())setLoading(false);});
  const client=vetoChartsSupabase();
  const sub=client?.auth.onAuthStateChange((event,session)=>{
   if(event!=="SIGNED_OUT"&&session?.user.id===userId)return;
   generation.current++;setSnapshot(null);renewalLock.current=false;setShowHistory(false);setBusy(false);setLoading(false);setError(true);
  });
  return()=>{alive=false;generation.current++;renewalLock.current=false;sub?.data.subscription.unsubscribe();};
 },[fetchMembership,reload,userId]);
 if(snapshotOwner!==userId||!snapshot?.ready)return <section className="vc-paid" data-pcc-membership-state={loading?"checking":"unverified"} aria-label={ru?"Проверка подписки":"Membership verification"}>
  <div className="vc-paid-top">
   <span><ShieldCheck size={16}/> VETO / MEMBERSHIP</span>
   <strong>{loading?(ru?"ПРОВЕРКА":"CHECKING"):(ru?"НЕ ПОДТВЕРЖДЕНО":"UNVERIFIED")}</strong>
  </div>
  <p className="vc-paid-message" role="status">{loading
   ?(ru?"Получаем подтверждённый статус подписки…":"Checking your verified membership status…")
   :(ru?"Сервер не может подтвердить статус подписки. Это не означает потерю оплаченного доступа."
       :"Membership verification is temporarily unavailable. This does not mean your paid access was revoked.")}</p>
  {!loading?<div className="vc-paid-actions">
   <button type="button" onClick={()=>setReload(value=>value+1)}>{ru?"Повторить проверку":"Retry membership check"}</button>
  </div>:null}
 </section>;
 const m=snapshot.membership;
 const active=snapshot.active&&m;
 const telegram=m?.cycle==="stars";
 const days=m?Math.ceil((Date.parse(m.activeUntil)-Date.now())/86400_000):0;
 const availablePlans=snapshot.checkoutPlans;
 const renewalHref=verifiedChartsRenewalHref(m?.tier,m?.cycle,availablePlans);
 const renewalAvailable=!!active&&!telegram&&m?.status!=="legacy"&&
  (!snapshot.inviteCheckout||m?.cycle==="monthly")&&
  !!snapshot.paymentsReady&&renewalHref!==null&&days<=7&&!m?.cancelAtPeriodEnd;
 // Do not downgrade a Research or legacy member through a generic pricing CTA.
 const chooseAvailable=!!snapshot.paymentsReady&&(!active||renewalAvailable)&&
  m?.tier!=="RESEARCH"&&availablePlans.length>0;
 const latest=snapshot.orders.filter(x=>x.status==="finished"&&x.completed_at)
   .sort((a,b)=>Date.parse(b.completed_at??"")-Date.parse(a.completed_at??""))[0];
 const welcome=!!latest&&Date.now()-Date.parse(latest.completed_at!)<7*86400_000;
 async function changeRenewal(cancelAtPeriodEnd:boolean){
  if(busy||renewalLock.current||!m||telegram)return;
  renewalLock.current=true;
  const version=generation.current;
  const current=()=>version===generation.current&&requestOwner.current===userId;
  setBusy(true);setError(false);
  try{
   const client=vetoChartsSupabase();
   if(!client)throw Error("AUTH_NOT_CONFIGURED");
   const before=await client.auth.getUser();
   const {data,error:sessionError}=await client.auth.getSession();
   if(!current()||before.error||before.data.user?.id!==userId||sessionError||!data.session||data.session.user.id!==userId)throw Error("SESSION_CHANGED");
   const response=await fetch("/api/vc-billing/membership",{
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(9000),
    headers:{Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},
    body:JSON.stringify({action:cancelAtPeriodEnd?"cancel_at_period_end":"resume_manual_renewal"}),
   });
   if(!response.ok)throw Error("CANCELLATION_FAILED");
   const updated=await response.json() as {ok?:boolean};
   if(updated.ok!==true)throw Error("RENEWAL_PREFERENCE_NOT_CONFIRMED");
   if(!current())return;
   const after=await client.auth.getUser();
   if(!current())return;
   if(after.error||after.data.user?.id!==userId){setSnapshot(null);setShowHistory(false);throw Error("SESSION_CHANGED");}
   const next=await fetchMembership();
   if(current())setSnapshot(next);
  }catch{if(current())setError(true);}
  finally{if(current()){renewalLock.current=false;setBusy(false);}}
 }
 return <section className="vc-paid" data-pcc-membership-state={active?"active":"inactive"} aria-label={ru?"Оплаченная подписка":"Paid membership"}>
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
   <div><small>{ru?"ОПЛАТА":"CHARGING"}</small><strong>{telegram?"Telegram Stars":m?.status==="legacy"?(ru?"Особый доступ":"Existing grant"):(ru?"Вручную":"Manual")}</strong></div>
  </div>:<div className="vc-paid-inactive">
   <LockKeyhole size={18}/>{ru?"Нет активной оплаченной подписки.":"No active paid membership."}
  </div>}
  <p className="vc-paid-message">{telegram
    ?(snapshot.recurring?(ru?"Продление каждые 30 дней через Telegram Stars.":"Renews every 30 days through Telegram Stars."):
      (ru?"Автопродление через Stars отключено.":"Telegram Stars renewal is off."))
    :ru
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
    {!active&&chooseAvailable&&(snapshot.inviteCheckout?availablePlans.map(plan=><a key={plan} href={"/billing?plan="+plan+"&cycle=monthly"}>
     <CalendarClock size={15}/>{ru?"Открыть приглашение":"Open invited checkout"} · {plan}<ArrowRight size={15}/>
    </a>):<a href="/pricing">
     <CalendarClock size={15}/>{ru?"Выбрать доступный тариф":"Choose an available plan"}<ArrowRight size={15}/>
    </a>)}
   {telegram&&<a href="https://t.me/vetointelligence_bot?startapp=membership">
     {ru?"Управлять подпиской в Telegram":"Manage in Telegram"}<ArrowRight size={15}/>
   </a>}
   {active&&!telegram&&m!.status!=="legacy"?<button type="button" onClick={()=>void changeRenewal(!m!.cancelAtPeriodEnd)} disabled={busy}>
    {m!.cancelAtPeriodEnd?(ru?"Разрешить ручное продление":"Resume manual renewal"):
     (ru?"Завершить в конце периода":"End at the paid-through date")}</button>:null}
   <a href={"mailto:"+CHARTS_PAYMENT_SUPPORT}>{ru?"Поддержка по оплате":"Billing support"}</a>
  </div>
  {snapshot.pendingPayableOrderId?<div className="vc-paid-actions">
   <a href={"/billing?orderId="+snapshot.pendingPayableOrderId}><CalendarClock size={15}/>
    {ru?"Открыть незавершённый счёт":"Open pending invoice"}<ArrowRight size={15}/></a>
  </div>:null}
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
   {snapshot.orders.slice(0,showHistory?snapshot.orders.length:5).map(o=>{
    const id=readChartsInvoiceId("orderId="+encodeURIComponent(o.order_id));
    const title=o.plan_code==="HELIX"?"HELIX Private":"VETO "+o.plan_code;
    const cycle=o.billing_cycle==="annual"?(ru?"год":"annual"):(ru?"месяц":"monthly");
    return <div key={o.order_id}>
     <span>{id?<a className="vc-paid-invoice-link" href={"/billing?orderId="+id}>{title} · {cycle}</a>:<>{title} · {cycle}</>}
      <small>{formatDate(o.created_at,locale)}</small></span>
     <strong>{new Intl.NumberFormat(locale,{style:"currency",currency:"USD"}).format(o.price_usd_cents/100)}</strong>
     <small className="vc-paid-history-status">{invoiceLabels[o.status]?.[ru?0:1]??(ru?"Уточняется":"Pending review")}</small>
    </div>;
   })}
   {snapshot.orders.length>5?<button className="vc-paid-history-more" type="button" aria-expanded={showHistory} onClick={()=>setShowHistory(value=>!value)}>
    {showHistory?(ru?"Свернуть историю":"Show fewer invoices"):(ru?"Показать последние счета":"Show recent invoices")}
   </button>:null}
   <p>{ru?"Откройте счёт, чтобы посмотреть номер заказа и статус оплаты.":"Open an invoice to review its reference and payment status."}</p>
  </div>:null}
  {error?<p role="alert" className="vc-paid-message">{ru?"Статус временно недоступен. Доступ не изменён.":"Billing status is temporarily unavailable. Your access is unchanged."}</p>:null}
 </section>;
}
