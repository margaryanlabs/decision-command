import {parseChartsCheckoutAvailability,readChartsInvoiceId,type EnabledChartsCheckoutPlan} from "./veto-charts-billing-availability.ts";

export type VerifiedChartsBillingSnapshot={
 ok:true;ready:true;paymentsReady:boolean;tier:string;active:boolean;recurring:boolean;
 pendingPayableOrderId:string|null;
 checkoutPlans:readonly EnabledChartsCheckoutPlan[];inviteCheckout:boolean;
 membership:null|{tier:string;cycle:string;status:string;activeFrom:string;activeUntil:string;cancelAtPeriodEnd:boolean};
 orders:ReadonlyArray<{order_id:string;plan_code:string;billing_cycle:string;price_usd_cents:number;status:string;created_at:string;completed_at:string|null}>;
 notifications:ReadonlyArray<{id:number;kind:string;order_id:string;created_at:string}>;
};
const asObject=(v:unknown):Record<string,unknown>|null=>
 v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const isDate=(v:unknown):v is string=>typeof v==='string'&&v.length<=80&&Number.isFinite(Date.parse(v));
const isText=(v:unknown):v is string=>typeof v==='string'&&v.length<=512;

/** A malformed account payload is not proof of FREE or of a paid term. */
export function readVerifiedChartsBillingSnapshot(input:unknown,nowMs=Date.now()):VerifiedChartsBillingSnapshot|null{
 if(!Number.isSafeInteger(nowMs)||nowMs<=0)return null;
 const payload=asObject(input);
 if(!payload||payload['ok']!==true||payload['ready']!==true||typeof payload['recurring']!=='boolean'||
  typeof payload['active']!=='boolean'||!Array.isArray(payload['orders'])||
  !Array.isArray(payload['notifications']))return null;
 const tier=payload['tier'];
 if(tier!=='FREE'&&tier!=='PLUS'&&tier!=='PRO')return null;
 const active=payload['active'];
 const source=payload['membership'];
 let membership:VerifiedChartsBillingSnapshot['membership']=null;
 if(active){
  const m=asObject(source);
  if(!m||tier==='FREE'||!(m['tier']===tier||(tier==='PRO'&&m['tier']==='HELIX'))||
   (m['cycle']!=='monthly'&&m['cycle']!=='annual'&&m['cycle']!=='legacy'&&m['cycle']!=='stars')||
   !isText(m['status'])||!isDate(m['activeFrom'])||!isDate(m['activeUntil'])||
   typeof m['cancelAtPeriodEnd']!=='boolean')return null;
  if(m['tier']==='HELIX'&&m['cycle']!=='monthly')return null;
  const from=Date.parse(m['activeFrom']),until=Date.parse(m['activeUntil']);
  if(until<=from||from>nowMs||until<=nowMs)return null;
  if(m['cycle']!=='legacy'&&((m['status']!=='active'&&m['status']!=='cancel_at_period_end')||
     m['cancelAtPeriodEnd']!==(m['status']==='cancel_at_period_end')))return null;
  if(m['cycle']==='legacy'&&m['cancelAtPeriodEnd']!==false)return null;
  // Legacy grants are Pro-only, not an alternate way to buy HELIX.
  if((m['cycle']==='legacy'||m['status']==='legacy')&&
     !(tier==='PRO'&&m['cycle']==='legacy'&&m['status']==='legacy'))return null;
  if(m['cycle']==='stars'&&(m['tier']!==tier||(tier!=='PLUS'&&tier!=='PRO')||
    (m['status']!=='active'&&m['status']!=='cancel_at_period_end')||
    m['cancelAtPeriodEnd']!==(m['status']==='cancel_at_period_end')))return null;
  membership={tier:m['tier'] as string,cycle:m['cycle'],status:m['status'],
   activeFrom:m['activeFrom'],activeUntil:m['activeUntil'],
   cancelAtPeriodEnd:m['cancelAtPeriodEnd']};
 }else if(tier!=='FREE'||source!==null)return null;
 if(payload['recurring']!==(membership?.cycle==='stars'&&membership.status==='active'))return null;
 const orders:VerifiedChartsBillingSnapshot['orders'][number][]=[];
 for(const row of payload['orders']){
  const x=asObject(row);if(!x)continue;
  if(!isText(x['order_id'])||!isText(x['plan_code'])||!isText(x['billing_cycle'])||
   !Number.isSafeInteger(x['price_usd_cents'])||Number(x['price_usd_cents'])<0||
   !isText(x['status'])||!isDate(x['created_at'])||
   (x['completed_at']!==null&&!isDate(x['completed_at'])))continue;
  orders.push({order_id:x['order_id'],plan_code:x['plan_code'],billing_cycle:x['billing_cycle'],
   price_usd_cents:x['price_usd_cents'] as number,status:x['status'],
   created_at:x['created_at'],completed_at:x['completed_at']});
 }
 const notifications:VerifiedChartsBillingSnapshot['notifications'][number][]=[];
 for(const row of payload['notifications']){
  const x=asObject(row);if(!x)continue;
  if(!Number.isSafeInteger(x['id'])||!isText(x['kind'])||!isText(x['order_id'])||!isDate(x['created_at']))continue;
  notifications.push({id:x['id'] as number,kind:x['kind'],order_id:x['order_id'],created_at:x['created_at']});
 }
 return {ok:true,ready:true,recurring:payload['recurring'],paymentsReady:payload['paymentsReady']===true,
  tier,active,membership,orders,notifications,
  checkoutPlans:parseChartsCheckoutAvailability({ready:payload['paymentsReady'],plans:payload['checkoutPlans']}),
  inviteCheckout:payload['inviteCheckout']===true,
  pendingPayableOrderId:typeof payload['pendingPayableOrderId']==='string'
   ?readChartsInvoiceId("orderId="+encodeURIComponent(payload['pendingPayableOrderId'])):null};
}
