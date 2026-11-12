import assert from "node:assert/strict";
import test from "node:test";
import {createHmac} from "node:crypto";
import {nowPaymentsCallbackUrl, vetoPaymentsEnabled, verifyNowPaymentsIpn, persistPaymentIpn} from "../src/lib/nowpayments.server.ts";

const ORDER_ID="veto_pro_monthly_11111111-1111-4111-8111-111111111111";
const ENV_KEYS=["NOWPAYMENTS_API_KEY","NOWPAYMENTS_IPN_SECRET","SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY","VITE_PUBLIC_APP_URL","VETO_PAYMENTS_ENABLED","VITE_VETO_CHARTS_PRODUCT_SITE","VETO_CHARTS_PRODUCT_SITE"];

async function isolated(fn) {
 const original=new Map(ENV_KEYS.map(key=>[key,process.env[key]]));
 const previousFetch=globalThis.fetch;
 try {
  process.env.NOWPAYMENTS_API_KEY="test-merchant-key";
  process.env.NOWPAYMENTS_IPN_SECRET="test-ipn-signature-secret";
  process.env.SUPABASE_URL="https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY="local-fake-server-secret";
  process.env.VITE_PUBLIC_APP_URL="https://veto-decision-command.vercel.app";
  delete process.env.VETO_PAYMENTS_ENABLED;
  delete process.env.VITE_VETO_CHARTS_PRODUCT_SITE;
  delete process.env.VETO_CHARTS_PRODUCT_SITE;
  return await fn();
 } finally {
  globalThis.fetch=previousFetch;
  for(const [key,value] of original) {if(value===undefined)delete process.env[key];else process.env[key]=value;}
 }
}
const payload={order_id:ORDER_ID,payment_id:"1234567",payment_status:"finished"};
const saved={order_id:ORDER_ID,provider:"NOWPAYMENTS",provider_payment_id:"1234567",price_amount:99,price_currency:"usd",pay_amount:99,pay_currency:"usdttrc20",payment_status:"waiting"};
const verified={order_id:ORDER_ID,payment_id:"1234567",payment_status:"finished",price_amount:99,price_currency:"usd",pay_currency:"usdttrc20"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json"}});}
function responseMock(order,provider=verified){
 const seen=[];
 globalThis.fetch=async(input,init={})=>{
  const url=String(input);
  seen.push({url,method:init.method||"GET"});
  if(url.startsWith("https://api.nowpayments.io/v1/payment/"))return json(provider);
  if(url.startsWith("https://example.supabase.co/rest/v1/veto_payment_orders?")&&(init.method||"GET")==="GET")return json([order]);
  if(url.startsWith("https://example.supabase.co/rest/v1/veto_payment_orders?")&&init.method==="PATCH")return new Response(null,{status:204});
  throw Error("Unexpected network call: "+url);
 };
 return seen;
}
test("callback is pinned to HTTPS production and cannot be forged by request Host",async()=>{
 await isolated(async()=>{
  assert.equal(nowPaymentsCallbackUrl(),"https://veto-decision-command.vercel.app/api/payments/now/ipn");
  process.env.VITE_PUBLIC_APP_URL="http://insecure.test";
  assert.equal(nowPaymentsCallbackUrl(),null);
  process.env.VITE_PUBLIC_APP_URL="https://veto-decision-command.vercel.app/redirect";
  assert.equal(nowPaymentsCallbackUrl(),null);
  delete process.env.VITE_PUBLIC_APP_URL;
  assert.equal(nowPaymentsCallbackUrl(),null);
  assert.equal(vetoPaymentsEnabled(),false);
  process.env.VETO_PAYMENTS_ENABLED="true";
  assert.equal(vetoPaymentsEnabled(),true);
 });
});
test("provider IPN must be validly signed with original secret",async()=>{
 await isolated(async()=>{
  const canonical=JSON.stringify({order_id:ORDER_ID,payment_id:"1234567",payment_status:"finished"});
  const good=createHmac("sha512","test-ipn-signature-secret").update(canonical).digest("hex");
  assert.equal(verifyNowPaymentsIpn(payload,good),true);
  assert.equal(verifyNowPaymentsIpn({...payload,payment_status:"waiting"},good),false);
  assert.equal(verifyNowPaymentsIpn(payload,"bad-signature"),false);
 });
});
test("signed finished event requires original stored order, matching provider identity and paid price",async()=>{
 await isolated(async()=>{
  const seen=responseMock(saved);
  const r=await persistPaymentIpn(payload);
  assert.deepEqual(r,{paymentId:"1234567",orderId:ORDER_ID,status:"finished"});
  assert.equal(seen.filter(x=>x.method==="PATCH").length,1);
  assert.equal(seen.filter(x=>x.url.startsWith("https://api.nowpayments.io/v1/payment/")).length,1);
 });
});
test("a signed finished event with a different stored payment ID never updates entitlement",async()=>{
 await isolated(async()=>{
  const seen=responseMock({...saved,provider_payment_id:"not-this-payment"});
  await assert.rejects(persistPaymentIpn(payload),/PAYMENT_ORDER_IDENTITY_MISMATCH/);
  assert.equal(seen.filter(x=>x.method==="PATCH").length,0);
 });
});
test("provider cannot confirm a cheaper or differently denominated finished payment",async()=>{
 await isolated(async()=>{
  const seen=responseMock(saved,{...verified,price_amount:1});
  await assert.rejects(persistPaymentIpn(payload),/PROVIDER_FINISHED_PAYMENT_MISMATCH/);
  assert.equal(seen.filter(x=>x.method==="PATCH").length,0);
 });
});
test("already completed payment cannot be overwritten by a replay",async()=>{
 await isolated(async()=>{
  const seen=responseMock({...saved,payment_status:"finished"});
  const r=await persistPaymentIpn(payload);
  assert.equal(r.status,"finished");
  assert.equal(seen.filter(x=>x.method==="PATCH").length,0);
 });
});

test("institutional merchant is never enabled inside a consumer Charts deployment",async()=>{
  await isolated(async()=>{
    process.env.VETO_PAYMENTS_ENABLED="true";
    process.env.VITE_VETO_CHARTS_PRODUCT_SITE="true";
    assert.equal(vetoPaymentsEnabled(),false);
    delete process.env.VITE_VETO_CHARTS_PRODUCT_SITE;
    process.env.VETO_CHARTS_PRODUCT_SITE="true";
    assert.equal(vetoPaymentsEnabled(),false);
    delete process.env.VETO_CHARTS_PRODUCT_SITE;
    assert.equal(vetoPaymentsEnabled(),true);
  });
});
