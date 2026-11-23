/** VETO Charts checkout: one-time crypto payment, never automatic renewal. */
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowRight,CheckCircle2,Copy,ExternalLink,LockKeyhole,
 RefreshCw,ShieldCheck,Wallet,AlertCircle} from "lucide-react";
import {CHARTS_PAYMENT_SUPPORT,CHARTS_PLANS,chartsPriceUsd,type ChartsBillingCycle} from "@/domain/veto-charts-commerce";
import {parseChartsCheckoutAvailability,readChartsInvoiceId} from "@/domain/veto-charts-billing-availability";
import {accountHref} from "@/domain/veto-charts-account-route";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {useI18n} from "@/lib/i18n";
import "./veto-charts-billing.css";
import "./veto-charts-billing-glass.css";
import "./veto-responsive-commerce.css";
type Plan="PLUS"|"PRO"|"HELIX";
type Coin="usdttrc20"|"usdterc20"|"btc"|"eth";
type Order={
 orderId:string;plan:Plan;cycle:ChartsBillingCycle;status:string;
 amountUsdCents:number;payCurrency:Coin;payAddress:string|null;
 payAmount:string|null;payExtraId:string|null;createdAt:string;paidAt:string|null;
};
type Api={ok?:boolean;ready?:boolean;plans?:Plan[];order?:Order;active?:boolean;tier?:string;
 membership?:{tier?:string|null}|null;code?:string;
 delivery?:{paid:boolean;paidTermActive:boolean;accessGranted:boolean};};
type PublicTerms={revision:string;countries:string[]};
const COINS:ReadonlyArray<{id:Coin;name:string}>=[
 {id:"usdttrc20",name:"USDT · TRON (TRC20)"},
 {id:"usdterc20",name:"USDT · Ethereum (ERC20)"},
 {id:"btc",name:"Bitcoin · BTC"},
 {id:"eth",name:"Ethereum · ETH"},
];
const billingCenter=accountHref("membership");
const paymentStatusLabel:Record<string,[string,string]>={
 created:["Счёт готовится","Preparing invoice"],
 waiting:["Ожидаем перевод","Awaiting transfer"],
 confirming:["Блокчейн подтверждает перевод","Confirming on-chain"],
 confirmed:["Перевод подтверждён","Transfer confirmed"],
 sending:["NOWPayments завершает расчёт","NOWPayments is settling the transfer"],
 partially_paid:["Получена часть суммы","Partial payment received"],
 finished:["Оплата подтверждена","Payment verified"],
 failed:["Платёж не прошёл","Payment failed"],
 expired:["Срок счёта истёк","Invoice expired"],
 refunded:["Платёж возвращён","Payment refunded"],
};
const finalStates=new Set(["finished","failed","expired","refunded"]);
function startPlan():Plan{
 if(typeof window==="undefined")return "PRO";
 const selected=new URLSearchParams(location.search).get("plan");
 return selected==="PLUS"?"PLUS":selected==="HELIX"?"HELIX":"PRO";
}
function startCycle():ChartsBillingCycle{
 if(typeof window==="undefined")return "monthly";
 const query=new URLSearchParams(location.search);
 return query.get("plan")==="HELIX"?"monthly":query.get("cycle")==="annual"?"annual":"monthly";
}
function message(code:string,ru:boolean){
 const messages:Record<string,[string,string]>={
  AUTH_REQUIRED:["Сначала войдите в Charts.","Sign in to Charts first."],
  EMAIL_VERIFICATION_REQUIRED:["Подтвердите email для оплаты.","Verify your email to pay."],
  CHANGE_PLAN_AFTER_EXPIRY:["Сменить тариф можно после окончания текущего периода.","You can switch plans after the current period expires."],
  RENEWAL_PREFERENCE_PAUSED:["Чтобы продлить подписку, сначала разрешите ручное продление в кабинете.","Resume manual renewal in Membership before creating an invoice."],
  RENEWAL_NOT_DUE:["Продление открывается за семь дней до окончания.","Renewals open seven days before expiry."],
  EXISTING_PRO_ACCESS:["Ваш Pro ещё активен. Повторная оплата заблокирована.","You already have Pro. Duplicate checkout is blocked."],
  CHECKOUT_ALREADY_IN_PROGRESS:["Есть незавершённый заказ. Проверьте его в кабинете.","You have a pending order. Check your account."],
  CHECKOUT_PREPARING:["Предыдущий заказ ещё формируется. Подождите и повторите проверку позже — новую оплату не создавайте.","An earlier invoice is still preparing. Check again later; do not initiate another payment."],
  PAYMENTS_NOT_OPEN:["Приём платежей сейчас выключен. Не переводите средства.","Checkout is currently paused. Do not send any funds."],
  RECONCILIATION_TOO_SOON:["Подождите 45 секунд перед повторной проверкой.","Wait 45 seconds between checks."],
  ORDER_NOT_BOUND:["Платёж готовится. Не переводите деньги.","Payment is preparing. Do not send funds."],
  BILLING_POLICY_ACCEPTANCE_REQUIRED:["Проверьте и примите условия оплаты.","Review and accept the billing terms."],
  BUYER_COUNTRY_NOT_AVAILABLE:["Выберите поддерживаемую страну проживания.","Choose a supported country of residence."],
  PAYMENT_REVIEW_REQUIRED:["Платёж требует проверки. Обратитесь в поддержку с номером заказа.","This payment needs review. Contact support with the order ID."],
  HELIX_NOT_LAUNCHED:["HELIX пока не принимает оплату. Доступ откроем после проверки сервиса.","HELIX checkout is not open until the service is certified."],
  HELIX_COHORT_FULL:["Все 500 мест HELIX заняты или зарезервированы.","All 500 HELIX places are taken or reserved."],
 };
 return messages[code]?.[ru?0:1]??(ru?"Операция временно недоступна. Не переводите средства повторно.":"Temporarily unavailable. Do not resend funds.");
}
export function VetoChartsBillingCheckout(){
 const {locale,setLocale}=useI18n();
 const ru=locale==="ru";
 const [plan,setPlan]=useState<Plan>(startPlan);
 const [cycle,setCycle]=useState<ChartsBillingCycle>(startCycle);
 const [coin,setCoin]=useState<Coin>("usdttrc20");
 const [requestedOrder,setRequestedOrder]=useState(()=>typeof window==="undefined"?null:readChartsInvoiceId(location.search));
 const [copied,setCopied]=useState<"address"|"amount"|null>(null);
 const [orderClock,setOrderClock]=useState(Date.now);
 const checkoutReturn=requestedOrder?"/billing?orderId="+requestedOrder:"/billing?plan="+plan+"&cycle="+cycle;
 const signInHref="/login?returnTo="+encodeURIComponent(checkoutReturn);
 const [gatewayReady,setGatewayReady]=useState(false);
 const [availablePlans,setAvailablePlans]=useState<Plan[]>([]);
 const [controlCycle,setControlCycle]=useState<ChartsBillingCycle|null>(null);
 const [publicTerms,setPublicTerms]=useState<PublicTerms|null>(null);
 const [acceptedRevision,setAcceptedRevision]=useState("");
 const [buyerCountry,setBuyerCountry]=useState("");
 const termsAccepted=!publicTerms||(acceptedRevision===publicTerms.revision&&publicTerms.countries.includes(buyerCountry));
 const ready=gatewayReady&&availablePlans.includes(plan)&&(!controlCycle||cycle===controlCycle);
 const [checking,setChecking]=useState(true);
 const [busy,setBusy]=useState(false);
 // React state updates are asynchronous: reject two taps in the same frame.
 const creatingOrderRef=useRef(false);
 // Shared epoch: a stale background poll cannot overrule checkout preflight.
 const availabilityEpochRef=useRef(0);
 const [error,setError]=useState("");
 const [order,setOrder]=useState<Order|null>(null);
 const [membershipConfirmed,setMembershipConfirmed]=useState(false);
 const [restoreAttempt,setRestoreAttempt]=useState(0);
 const [orderRecovery,setOrderRecovery]=useState<"checking"|"ready"|"sign-in"|"failed">("checking");
 // Do not carry another member's restored invoice into a switched session.
 const activeOwnerRef=useRef<string|null|undefined>(undefined);
 const ownerGenerationRef=useRef(0);
 // A successful owner-scoped ledger read pins the identity for the next charge.
 const verifiedRecoveryOwnerRef=useRef<string|null>(null);
 useEffect(()=>{
  const client=vetoChartsSupabase();if(!client)return;
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
   const nextOwner=session?.user?.id??null;
   const previous=activeOwnerRef.current;
   activeOwnerRef.current=nextOwner;
   if((previous!==undefined&&previous!==nextOwner)||
      (verifiedRecoveryOwnerRef.current!==null&&verifiedRecoveryOwnerRef.current!==nextOwner)){
    verifiedRecoveryOwnerRef.current=null;
    ownerGenerationRef.current++;
    availabilityEpochRef.current++;
    setGatewayReady(false);
    setAvailablePlans([]);
    setControlCycle(null);
    setPublicTerms(null);
    setAcceptedRevision("");
    setBuyerCountry("");
    setOrder(null);
    setCopied(null);
    setMembershipConfirmed(false);
    setOrderRecovery("checking");
    setRestoreAttempt(n=>n+1);
   }
  });
  return()=>{subscription.unsubscribe();};
 },[]);

 // Never enable new checkout while the owner-scoped ledger might contain
 // a pending invoice. Recovery also works if acceptance of *new* orders stops.
 useEffect(()=>{
  if(order)return;
  let active=true;
  verifiedRecoveryOwnerRef.current=null;
  const generation=ownerGenerationRef.current;
  const valid=()=>active&&ownerGenerationRef.current===generation;
  setOrderRecovery("checking");
  const restore=async()=>{
   try{
    const client=vetoChartsSupabase();
    if(!client){if(valid())setOrderRecovery("sign-in");return;}
    const {data,error:sessionError}=await client.auth.getSession();
    if(sessionError)throw Error("SESSION_CHECK_UNAVAILABLE");
    const token=data.session?.access_token;
    const recoveredOwner=data.session?.user?.id;
    if(!token||!recoveredOwner){if(valid())setOrderRecovery("sign-in");return;}
    const headers={Authorization:"Bearer "+token};
    const response=await fetch("/api/vc-billing/membership",{headers,cache:"no-store",signal:AbortSignal.timeout(9000)});
    if(!response.ok)throw Error("ORDER_LEDGER_UNAVAILABLE");
    const body=await response.json() as {ok?:unknown;ready?:unknown;orders?:unknown;pendingPayableOrderId?:unknown};
    if(body.ok!==true||body.ready!==true||!Array.isArray(body.orders))
     throw Error("ORDER_LEDGER_UNVERIFIED");
    // The server returns a separately queried owner-only unpaid invoice;
    // visible history is bounded and must NOT be a payment-recovery index.
    // An old server lacking this field cannot safely authorize a new checkout.
    if(!Object.prototype.hasOwnProperty.call(body,"pendingPayableOrderId"))
     throw Error("ORDER_RECOVERY_NOT_CONFIGURED");
    const pendingId=body.pendingPayableOrderId;
    if(pendingId!==null&&typeof pendingId!=="string")
     throw Error("ORDER_RECOVERY_UNVERIFIED");
    const candidate=requestedOrder?{order_id:requestedOrder}:typeof pendingId==="string"?{order_id:pendingId}:undefined;
    if(candidate){
     const status=await fetch("/api/vc-billing/status?orderId="+encodeURIComponent(candidate.order_id),{
      headers,cache:"no-store",signal:AbortSignal.timeout(9000)});
     if(!status.ok)throw Error("ORDER_STATUS_UNAVAILABLE");
     const result=await status.json() as {ok?:unknown;order?:Order};
     if(result.ok!==true||!result.order||
        result.order.orderId!==candidate.order_id)throw Error("ORDER_STATUS_UNVERIFIED");
     if(valid())setOrder(result.order);
    }
    if(valid()){
     verifiedRecoveryOwnerRef.current=recoveredOwner;
     setOrderRecovery("ready");
    }
   }catch{
    // A failed ledger/status read must never permit a second payment attempt.
    if(valid())setOrderRecovery("failed");
   }
  };
  void restore();
  return()=>{active=false;};
 },[order?.orderId,restoreAttempt,requestedOrder]);
 // Availability can change while checkout is open. A former merchant-ready
 // response must not keep showing a payable wallet after a tab resumes.
 useEffect(()=>{
  let alive=true;
  const refreshAvailability=async()=>{
   const thisRequest=++availabilityEpochRef.current;
   try{
    const {plans:allowed,cycle:fixedCycle,terms}=await readAvailability(verifiedRecoveryOwnerRef.current??undefined);
    if(!alive||thisRequest!==availabilityEpochRef.current)return;
    setGatewayReady(allowed.length>0);
    setAvailablePlans([...allowed]);
    setControlCycle(fixedCycle);
    setPublicTerms(terms);
   }catch{
    if(alive&&thisRequest===availabilityEpochRef.current){
     setGatewayReady(false);setAvailablePlans([]);setControlCycle(null);
    }
   }finally{
    if(alive&&thisRequest===availabilityEpochRef.current)setChecking(false);
   }
  };
  const onVisibility=()=>{
   if(document.visibilityState==="hidden"){
    // A hidden tab loses permission to present a payable wallet.
    availabilityEpochRef.current++;
    setGatewayReady(false);setAvailablePlans([]);setControlCycle(null);
   }else void refreshAvailability();
  };
  const onFocus=()=>void refreshAvailability();
  void refreshAvailability();
  const timer=window.setInterval(()=>{
   if(document.visibilityState==="visible")void refreshAvailability();
  },15000);
  document.addEventListener("visibilitychange",onVisibility);
  window.addEventListener("focus",onFocus);
  return()=>{
   alive=false;availabilityEpochRef.current++;window.clearInterval(timer);
   document.removeEventListener("visibilitychange",onVisibility);
   window.removeEventListener("focus",onFocus);
  };
 },[orderRecovery]);
 useEffect(()=>{if(controlCycle&&availablePlans.includes(plan))setCycle(controlCycle);},[controlCycle,availablePlans,plan]);
 // HELIX has no annual SKU. A stale annual selection is reset to monthly.
 useEffect(()=>{if(plan==="HELIX"&&cycle==="annual")setCycle("monthly");},[plan,cycle]);
 async function sessionToken(expectedOwner?:string){
  const client=vetoChartsSupabase();
  if(!client)return null;
  const {data,error:err}=await client.auth.getSession();
  if(err||!data.session||
     (expectedOwner&&data.session.user.id!==expectedOwner))return null;
  return data.session.access_token;
 }
 async function readAvailability(expectedOwner?:string):Promise<{plans:readonly Plan[];cycle:ChartsBillingCycle|null;terms:PublicTerms|null}>{
  const token=expectedOwner?await sessionToken(expectedOwner):null;
  if(expectedOwner&&!token)throw Error("AUTH_REQUIRED");
  const response=await fetch("/api/vc-billing/availability",{cache:"no-store",
   ...(token?{headers:{Authorization:"Bearer "+token}}:{}),signal:AbortSignal.timeout(8000)});
  const payload=response.ok?await response.json() as {controlCycle?:unknown;policyRevision?:unknown;buyerCountries?:unknown}|null:null;
  const countries=Array.isArray(payload?.buyerCountries)?payload.buyerCountries.filter(
   (country:unknown):country is string=>typeof country==="string"&&/^[A-Z]{2}$/.test(country)):[];
  return {plans:parseChartsCheckoutAvailability(payload),
   cycle:payload?.controlCycle==="monthly"||payload?.controlCycle==="annual"?payload.controlCycle:null,
   terms:typeof payload?.policyRevision==="string"&&countries.length?{revision:payload.policyRevision,countries}:null};
 }
 async function api(path:string,method:"GET"|"POST",data?:unknown,expectedOwner?:string):Promise<Api>{
  const token=await sessionToken(expectedOwner);
  if(!token)throw Error("AUTH_REQUIRED");
  const r=await fetch(path,{method,cache:"no-store",headers:{
   authorization:"Bearer "+token,
   ...(data?{"content-type":"application/json"}:{})},
   ...(data?{body:JSON.stringify(data)}:{})});
  const result=await r.json() as Api;
  if(!r.ok||result.ok!==true)throw Error(result.code??"BILLING_TEMPORARILY_UNAVAILABLE");
  return result;
 }
 /**
  * Only this owner's settled HELIX invoice plus server-paid entitlement
  * can confirm delivery. Legacy PRO and pilot status do not count.
  */
 async function confirmedDelivery(currentOrder:Order,expectedOwner?:string):Promise<boolean>{
  if(currentOrder.plan==="HELIX"){
   const result=await api("/api/vc-billing/delivery?orderId="+encodeURIComponent(currentOrder.orderId),
    "GET",undefined,expectedOwner);
   return result.delivery?.paid===true&&result.delivery.accessGranted===true;
  }
  const membership=await api("/api/vc-billing/membership","GET",undefined,expectedOwner);
  return membership.active===true&&membership.tier===currentOrder.plan;
 }
 async function create(){
  if(!ready||busy||creatingOrderRef.current||orderRecovery!=="ready"||(plan==="HELIX"&&cycle!=="monthly"))return;
  const expectedOwner=verifiedRecoveryOwnerRef.current;
  if(!expectedOwner||
     (activeOwnerRef.current!==undefined&&activeOwnerRef.current!==expectedOwner))return;
  creatingOrderRef.current=true;
  const generation=ownerGenerationRef.current;
  setBusy(true);setError("");
  try{
   // Recheck immediately before creating any provider order; UI freshness is
   // not authorization, but stale or unreachable merchant state fails closed.
   const checkEpoch=++availabilityEpochRef.current;
   let allowed:readonly ("PLUS"|"PRO"|"HELIX")[]=[];
   let fixedCycle:ChartsBillingCycle|null=null;
   let terms:PublicTerms|null=null;
   try{
    const availability=await readAvailability(expectedOwner);
    allowed=availability.plans;
    fixedCycle=availability.cycle;
    terms=availability.terms;
   }catch{
    if(generation===ownerGenerationRef.current&&checkEpoch===availabilityEpochRef.current){
     setGatewayReady(false);setAvailablePlans([]);setControlCycle(null);
    }
    throw Error("PAYMENTS_NOT_OPEN");
   }
   if(generation!==ownerGenerationRef.current||
      (activeOwnerRef.current!==undefined&&activeOwnerRef.current!==expectedOwner)||
      verifiedRecoveryOwnerRef.current!==expectedOwner||
      checkEpoch!==availabilityEpochRef.current)return;
   setGatewayReady(allowed.length>0);
   setAvailablePlans([...allowed]);
   setControlCycle(fixedCycle);
   setPublicTerms(terms);
   if(!allowed.includes(plan))throw Error("PAYMENTS_NOT_OPEN");
   if(fixedCycle&&cycle!==fixedCycle)throw Error("PAYMENTS_NOT_OPEN");
   if(terms&&acceptedRevision!==terms.revision)throw Error("BILLING_POLICY_ACCEPTANCE_REQUIRED");
   if(terms&&!terms.countries.includes(buyerCountry))throw Error("BUYER_COUNTRY_NOT_AVAILABLE");
   const r=await api("/api/vc-billing/checkout","POST",{plan,cycle,payCurrency:coin,
    ...(terms?{policyRevision:acceptedRevision,buyerCountry}:{})},expectedOwner);
   if(!r.order)throw Error("ORDER_MISSING");
   if(generation===ownerGenerationRef.current){setMembershipConfirmed(false);setOrder(r.order);}
  }catch(e){if(generation===ownerGenerationRef.current)
   setError(message(e instanceof Error?e.message:"",ru));}
  finally{creatingOrderRef.current=false;setBusy(false);}
 }
 async function refresh(force:boolean){
  if(!order||busy)return;
  const generation=ownerGenerationRef.current;
  if(force)setBusy(true);
  try{
   const owner=verifiedRecoveryOwnerRef.current??undefined;
   if(force&&(!finalStates.has(order.status)||
      (order.status==="finished"&&order.plan==="HELIX"&&!membershipConfirmed)))
      await api("/api/vc-billing/reconcile","POST",{orderId:order.orderId},owner);
   const state=await api("/api/vc-billing/status?orderId="+encodeURIComponent(order.orderId),"GET",undefined,owner);
   if(!state.order||state.order.orderId!==order.orderId)throw Error("ORDER_MISMATCH");
   if(generation!==ownerGenerationRef.current)return;
   setOrder(state.order);
   if(state.order.status==="finished"){
    const granted=await confirmedDelivery(state.order,owner);
    if(generation!==ownerGenerationRef.current)return;
    setMembershipConfirmed(granted);
   }else setMembershipConfirmed(false);
   if(force)setError("");
  }catch(e){if(force&&generation===ownerGenerationRef.current)
   setError(message(e instanceof Error?e.message:"",ru));}
  finally{if(force)setBusy(false);}
 }
 useEffect(()=>{
  if(!order||finalStates.has(order.status))return;
  const timer=window.setInterval(()=>{
   if(document.visibilityState==="visible")void refresh(false);
  },15000);
  return()=>window.clearInterval(timer);
 },[order?.orderId,order?.status]);
 // A verified provider finish is not the same as confirmed access; continue
 // polling the consumer membership ledger until the atomic grant is visible.
 useEffect(()=>{
  if(order?.status!=="finished"||membershipConfirmed)return;
  let alive=true;
  const generation=ownerGenerationRef.current;
  const check=async()=>{
   try{
    const granted=await confirmedDelivery(order,verifiedRecoveryOwnerRef.current??undefined);
    if(alive&&generation===ownerGenerationRef.current&&granted)
     setMembershipConfirmed(true);
   }catch{/* fail closed; never infer paid access locally */}
  };
  void check();
  const timer=window.setInterval(()=>void check(),9000);
  return()=>{alive=false;window.clearInterval(timer);};
 },[order?.orderId,order?.status,membershipConfirmed,requestedOrder]);
 useEffect(()=>{
  if(!order||order.status!=="waiting")return;
  setOrderClock(Date.now());
  const timer=window.setInterval(()=>setOrderClock(Date.now()),10000);
  return()=>window.clearInterval(timer);
 },[order?.orderId,order?.status]);
 async function copyInvoiceValue(value:string,field:"address"|"amount"){
  try{
   await navigator.clipboard.writeText(value);
   setCopied(field);
  }catch{
   setError(ru?"Скопируйте значение вручную.":"Copy the value manually.");
  }
 }
 const amount=chartsPriceUsd(plan,plan==="HELIX"?"monthly":cycle);
 const paid=order?.status==="finished"&&membershipConfirmed;
 const currentStep=order?(paid?3:2):1;
 const orderEnabled=!!order&&gatewayReady&&availablePlans.some(option=>option===order.plan)&&
  (!controlCycle||controlCycle===order.cycle);
 const invoiceAge=order?orderClock-Date.parse(order.createdAt):Number.NaN;
 const freshInvoice=Number.isFinite(invoiceAge)&&invoiceAge<24*60*60*1000;
 const paymentDetails=orderEnabled&&order?.status==="waiting"&&freshInvoice&&!!order.payAmount&&!!order.payAddress;
 return <main className="vc-billing" lang={ru?"ru":"en"}>
  <header className="vc-billing-header">
   <a href="/pricing"><ArrowLeft size={15}/>{ru?"Тарифы":"Membership"}</a>
   <a href="/" className="vc-billing-logo" aria-label="VETO Charts"><img src="/veto-mark.svg" width={36} height={36} alt=""/><span><strong>VETO</strong><small>CHARTS</small></span></a>
   <button onClick={()=>setLocale(ru?"en":"ru")} type="button">{ru?"RU / EN":"EN / RU"}</button>
  </header>
  <nav className="vc-billing-progress" aria-label={ru?"Этапы оформления подписки":"Membership checkout steps"}>
   <ol>
    {[
     ru?"Выбор тарифа":"Select plan",
     ru?"Оплата":"Payment",
     ru?"Доступ":"Access",
    ].map((name,index)=><li key={name}
     aria-current={index+1===currentStep?"step":undefined}
     data-completed={index+1<currentStep?"true":"false"}>
      <b>{String(index+1).padStart(2,"0")}</b><span>{name}</span>
     </li>)}
   </ol>
  </nav>
  <div className="vc-billing-layout">
   <section className="vc-billing-intro">
    <h1>{ru?"Оформление подписки":"Membership checkout"}</h1>
    <p>{ru
     ?"Один платёж — один оплаченный период. Мы не списываем деньги автоматически. Права открываются только после серверного подтверждения NOWPayments."
     :"One payment buys one period. There are no recurring charges. Access opens only after independent server verification from NOWPayments."}</p>
    <ul>
     <li><ShieldCheck size={17}/>{ru?"Платёж проверяется сервером":"Server-verified payment"}</li>
     <li><Wallet size={17}/>{ru?"Криптовалюта через NOWPayments":"Crypto via NOWPayments"}</li>
    </ul>
   </section>
   <section className="vc-billing-card">
    <div className="vc-billing-kicker">VETO / {order?"PAYMENT STATUS":"PLAN SELECTION"}</div>
    {checking?<p role="status">{ru?"Проверяем платежный сервис…":"Checking payment availability…"}</p>:
     !ready&&!order?<div className="vc-billing-locked" role="status">
      <div className="vc-billing-gate"><LockKeyhole size={13}/>{ru?"ТАРИФ НЕДОСТУПЕН":"PLAN UNAVAILABLE"}</div>
      <h2>{plan==="HELIX"?(ru?"HELIX — доступ пока закрыт":"HELIX — access not open"):
        (ru?"Оплата ещё не открыта":"Payments aren't live yet")}</h2>
      <p className="vc-billing-preview-lead">{gatewayReady
       ?(ru?"Можно выбрать другой доступный тариф или проверить ранее выставленный счёт.":"Choose another available plan or check an existing invoice.")
       :(ru?"Можно посмотреть тарифы и проверить ранее выставленный счёт.":"You can compare plans and check an existing invoice.")}</p>
      <div className="vc-billing-segments" role="group" aria-label={ru?"Тариф для просмотра":"Preview plan"}>
       {(["PLUS","PRO","HELIX"] as const).map(p=><button type="button" key={p}
        aria-pressed={plan===p} onClick={()=>setPlan(p)}>{p}<small>{"$"+CHARTS_PLANS[p].monthlyUsd}</small></button>)}
      </div>
      <div className="vc-billing-segments" role="group" aria-label={ru?"Период для просмотра":"Preview period"}>
       <button type="button" disabled={controlCycle==="annual"} aria-pressed={cycle==="monthly"} onClick={()=>setCycle("monthly")}>{ru?"Месяц":"Monthly"}</button>
       <button type="button" disabled={plan==="HELIX"||controlCycle==="monthly"} aria-pressed={cycle==="annual"} onClick={()=>setCycle("annual")}>{ru?"Год":"Annual"}</button>
      </div>
      <div className="vc-billing-preview-price">
       <small>{ru?"СТОИМОСТЬ ТАРИФА":"PLAN PRICE"} / {plan}</small>
       <strong>{"$"+amount}<span>{cycle==="monthly"?(ru?"/ мес.":"/ month"):(ru?"/ год":"/ year")}</span></strong>
      </div>
      <button type="button" className="vc-billing-primary" disabled>
       <LockKeyhole size={15}/>{ru?"Приём оплаты пока выключен":"Checkout currently disabled"}
      </button>
      <div className="vc-billing-preview-actions">
       <a href="/pricing">{ru?"Сравнить возможности":"Compare features"}<ArrowRight size={14}/></a>
       <a href={signInHref}>
        <LockKeyhole size={14} aria-hidden="true"/>
        {ru?"Проверить ранее созданный заказ":"Check an existing order"}
       </a>
      </div>
      {orderRecovery==="checking"?<p role="status">{ru
       ?"Проверяем ваш предыдущий заказ, даже если новые платежи закрыты."
       :"Checking your earlier invoice even though new checkout is paused."}</p>:null}
      {orderRecovery==="failed"?<button type="button" className="vc-billing-check"
       onClick={()=>setRestoreAttempt(n=>n+1)}>
        <RefreshCw size={16} aria-hidden="true"/>
        {ru?"Повторить проверку заказа":"Retry invoice check"}
       </button>:null}
      <p>{ru?"Это просмотр тарифов, а не платёжный адрес. Не отправляйте криптовалюту до активации checkout."
       :"This is a pricing preview, not a payment address. Do not send crypto before checkout is active."}</p>
     </div>:
     !order?<>
      <h2>{ru?"Ваш тариф":"Your membership"}</h2>
      <div className="vc-billing-segments" role="group" aria-label={ru?"Тариф":"Plan"}>
       {availablePlans.map(p=><button type="button" key={p}
        aria-pressed={plan===p} onClick={()=>setPlan(p)}>{p}<small>{"$"+CHARTS_PLANS[p].monthlyUsd}</small></button>)}
      </div>
      <div className="vc-billing-segments" role="group" aria-label={ru?"Период":"Period"}>
       <button type="button" disabled={controlCycle==="annual"} aria-pressed={cycle==="monthly"} onClick={()=>setCycle("monthly")}>{ru?"Месяц":"Monthly"}</button>
       <button type="button" disabled={plan==="HELIX"||controlCycle==="monthly"} aria-pressed={cycle==="annual"} onClick={()=>setCycle("annual")}>{ru?"Год":"Annual"}</button>
      </div>
      <label htmlFor="vc-billing-currency">{ru?"Монета и сеть":"Coin and network"}</label>
      <select id="vc-billing-currency" value={coin} onChange={e=>setCoin(e.target.value as Coin)}>
       {COINS.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
      <div className="vc-billing-total"><span>{ru?"РАЗОВЫЙ ПЛАТЁЖ":"ONE-TIME CHARGE"}</span>
       <strong>{"$"+amount}</strong><small>USD</small></div>
      <p className="vc-billing-muted">{ru
       ?"Сначала создайте заказ. Отправляйте монеты только после появления проверенного адреса и сети."
       :"Create an order first. Send coins only after you see the verified payment address and network."}</p>
      {orderRecovery!=="ready"?<div className="vc-billing-muted" role="status">
       {orderRecovery==="checking"
        ?(ru?"Проверяем незавершённые заказы перед новой оплатой…":"Checking existing orders before a new payment…")
        :orderRecovery==="sign-in"
         ?<a href={signInHref}>
            {ru?"Войти в Charts, чтобы проверить заказы":"Sign in to Charts to check your orders"}
           </a>
         :<><span>{ru
           ?"Не удалось проверить незавершённые заказы. Новый платёж заблокирован."
           :"Existing orders could not be verified. New checkout is blocked."}</span>
           <button type="button" className="vc-billing-check" onClick={()=>setRestoreAttempt(v=>v+1)}>
            {ru?"Повторить проверку":"Retry order check"}
           </button></>}
      </div>:null}
      {publicTerms&&<>
       <label htmlFor="vc-billing-country">{ru?"Страна проживания":"Country of residence"}</label>
       <select id="vc-billing-country" value={buyerCountry} onChange={event=>setBuyerCountry(event.target.value)}>
        <option value="">{ru?"Выбрать страну":"Select country"}</option>
        {publicTerms.countries.map(country=><option key={country} value={country}>{new Intl.DisplayNames([locale],{type:"region"}).of(country)}</option>)}
       </select>
       <label className="vc-billing-muted">
        <input type="checkbox" checked={acceptedRevision===publicTerms.revision}
         onChange={event=>setAcceptedRevision(event.target.checked?publicTerms.revision:"")}/>{" "}
        {ru?"Принимаю условия продажи, оплаты и возврата":"I accept the terms of sale, billing and refunds"}
       </label>
      </>}
      <button type="button" className="vc-billing-primary" disabled={busy||orderRecovery!=="ready"||!termsAccepted}
       onClick={()=>void create()}>{busy?(ru?"Создаём…":"Creating…"):(ru?"Создать защищённый платёж":"Create secure payment")}<ArrowRight size={16}/></button>
      <p className="vc-billing-muted">{ru?"Продление вручную. Смена плана после окончания периода.":"Manual renewal. Change plan after your current period."}</p>
      <p className="vc-billing-muted"><a href="/terms">{ru?"Условия":"Terms"}</a>{" · "}<a href="/billing-policy">{ru?"Оплата":"Billing"}</a>{" · "}<a href="/refund-policy">{ru?"Возвраты":"Refunds"}</a></p>
     </>:<>
      {!orderEnabled&&!finalStates.has(order.status)?<p className="vc-billing-warning" role="status">{ru
       ?"Приём новых платежей приостановлен. Старый заказ показан только для проверки статуса — не отправляйте средства."
       :"New payments are paused. This existing order is shown for status tracking only — do not send funds."}</p>:null}
      <div className="vc-billing-status">
       <small>{order.plan} / {order.cycle.toUpperCase()}</small>
       <h2>{paid?(ru?"Доступ активирован":"Access activated"):
        order.status==="finished"&&!requestedOrder?(ru?"Сверяем подписку":"Verifying membership"):
        paymentStatusLabel[order.status]?.[ru?0:1]??(ru?"Проверяем статус":"Checking status")}</h2>
       <span>{new Intl.NumberFormat(locale,{style:"currency",currency:"USD"}).format(order.amountUsdCents/100)}</span>
      </div>
      {paid?<div className="vc-billing-paid" role="status">
       <CheckCircle2 size={34}/>
       <p>{ru?"Оплата подтверждена, подписка активна.":"Your payment is verified and your membership is active."}</p>
       <a href={order.plan==="HELIX"?"/helix-private":billingCenter}>
         {order.plan==="HELIX"?(ru?"Открыть HELIX Private":"Open HELIX Private"):
          (ru?"Управлять подпиской":"Manage membership")}<ArrowRight size={16}/>
        </a>
        {order.plan==="HELIX"?<a href={billingCenter}>
         {ru?"Подписка и квитанции":"Membership & receipts"}<ArrowRight size={14}/>
        </a>:null}
      </div>:
      paymentDetails&&order.payAmount&&order.payAddress?<>
       <div className="vc-billing-detail"><small>{ru?"Монета и сеть":"Coin and network"}</small>
        <strong>{COINS.find(option=>option.id===order.payCurrency)?.name??order.payCurrency.toUpperCase()}</strong></div>
       <div className="vc-billing-address"><small>{ru?"Точная сумма перевода":"Exact transfer amount"}</small>
        <div><code>{order.payAmount}</code><button type="button" aria-label={ru?"Скопировать сумму":"Copy amount"}
         onClick={()=>void copyInvoiceValue(order.payAmount!,"amount")}><Copy size={16}/></button></div>
       </div>
       <div className="vc-billing-address"><small>{ru?"Адрес NOWPayments":"NOWPayments address"}</small>
        <div><code>{order.payAddress}</code><button type="button" aria-label={ru?"Скопировать адрес":"Copy address"}
         onClick={()=>void copyInvoiceValue(order.payAddress!,"address")}><Copy size={16}/></button></div>
       </div>
       {order.payExtraId?<div className="vc-billing-detail"><small>MEMO / TAG</small><strong>{order.payExtraId}</strong></div>:null}
       {copied&&<p role="status" className="vc-billing-muted">{copied==="amount"?(ru?"Сумма скопирована":"Amount copied"):(ru?"Адрес скопирован":"Address copied")}</p>}
       <p className="vc-billing-warning"><AlertCircle size={16}/>{ru
        ?"Не отправляйте средства в другой сети или повторно. Это может привести к безвозвратной потере."
        :"Do not use a different network or pay twice. This may permanently lose your funds."}</p>
      </>:<div className="vc-billing-muted" role="status">
       {order.status==="partially_paid"?<>
        {ru?"Получена часть суммы. ":"A partial payment was received. "}
        <a href={"mailto:"+CHARTS_PAYMENT_SUPPORT+"?subject="+encodeURIComponent("VETO billing "+order.orderId)}>
         {ru?"Связаться с поддержкой":"Contact billing support"}</a>
       </>:order.status==="waiting"&&!freshInvoice?
        (ru?"Счёт требует повторной сверки. Проверьте статус перед переводом.":"This invoice needs a status check before you transfer funds."):
        order.status!=="finished"&&(ru?"Не переводите средства повторно, пока статус не подтверждён.":"Do not resend funds until the status is verified.")}
      </div>}
      {order.status==="finished"&&!paid?<div className="vc-billing-warning" role="status">
         <p>{ru
          ?"Платёж подтверждён. Проверяем активацию доступа на сервере. Не оплачивайте второй раз."
          :"Payment confirmed. Verifying server-side access. Do not pay again."}</p>
         <button type="button" className="vc-billing-check" disabled={busy} onClick={()=>void refresh(true)}>
          <RefreshCw size={16}/>{ru?"Повторить проверку доступа":"Recheck access"}
         </button>
         <a href={"mailto:"+CHARTS_PAYMENT_SUPPORT+"?subject="+encodeURIComponent("HELIX delivery "+order.orderId)}>
          {ru?"Поддержка по заказу":"Order support"}
         </a>
        </div>:null}
       {!finalStates.has(order.status)&&<button type="button" className="vc-billing-check" disabled={busy} onClick={()=>void refresh(true)}>
        <RefreshCw size={16}/>{ru?"Проверить оплату":"Verify payment"}</button>}
      {(["failed","expired","refunded"].includes(order.status)||order.status==="finished"&&requestedOrder&&paid)?<button
       type="button" className="vc-billing-check" disabled={busy}
       onClick={()=>{
        // Never issue checkout from this action. A clean owner ledger read
        // must complete again before the new-payment button can be enabled.
        setMembershipConfirmed(false);
        setCopied(null);
        setError("");
        if(requestedOrder){
         history.replaceState(history.state,"","/billing?plan="+plan+"&cycle="+cycle);
         setRequestedOrder(null);
        }
        setOrderRecovery("checking");
        setRestoreAttempt(n=>n+1);
        setOrder(null);
       }}>
        <RefreshCw size={16} aria-hidden="true"/>
        {ru?"Выбрать тариф заново после проверки заказов":"Choose a plan after checking existing orders"}
      </button>:null}
      <p className="vc-billing-orderid">{ru?"Заказ":"Order"}: <code>{order.orderId}</code></p>
      <a className="vc-billing-return" href={billingCenter}>{ru?"Подписка и счета":"Membership & invoices"}<ExternalLink size={15}/></a>
     </>}
    {!order&&requestedOrder&&orderRecovery==="failed"?<a className="vc-billing-return" href={billingCenter}>
     {ru?"Вернуться к своим счетам":"Return to your invoices"}<ArrowRight size={15}/></a>:null}
    {error?<p role="alert" className="vc-billing-error">{error}</p>:null}
   </section>
  </div>
  <footer className="vc-billing-footer">VETO CHARTS · MARGARYAN LABS <a href="/support">{ru?"Поддержка":"Support"}</a></footer>
 </main>;
}
