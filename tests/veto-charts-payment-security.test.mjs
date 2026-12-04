import assert from "node:assert/strict";
import test from "node:test";
import {createHmac} from "node:crypto";
import {permittedBillingWrite} from "../src/lib/veto-charts-billing-http.server.ts";
import {chartsApprovedSaleCountries,readPublishedChartsSeller} from "../src/lib/veto-charts-seller.server.ts";
import {
  chartsIpnCallbackUrl,chartsPaymentsConfigured,verifyChartsIpnSignature,
} from "../src/lib/veto-charts-payments.server.ts";

const secret="a-long-charts-only-secret-that-is-not-the-institutional-key";
const payload={payment_status:"finished",payment_id:123456789,order_id:"vc_pro_monthly_11111111-1111-4111-8111-111111111111"};
const canonical=JSON.stringify({order_id:payload.order_id,payment_id:payload.payment_id,payment_status:payload.payment_status});
const signed=createHmac("sha512",secret).update(canonical).digest("hex");

test("seller publication is explicit and never falls back to private address data",()=>{
  const pending={VETO_CHARTS_SELLER_LEGAL_NAME:"Example Owner",VETO_CHARTS_SELLER_COUNTRY:"AM",
    VETO_CHARTS_SELLER_TYPE:"individual",VETO_CHARTS_SELLER_PRIVATE_ADDRESS:"private test value"};
  assert.equal(readPublishedChartsSeller(pending),null);
  const approved={...pending,VETO_CHARTS_SELLER_POLICY_APPROVED:"charts-billing-v1"};
  assert.equal(readPublishedChartsSeller(approved),null);
  const undisclosed={...approved,VETO_CHARTS_SELLER_ADDRESS_DISCLOSURE:"no-address-required"};
  assert.equal(readPublishedChartsSeller(undisclosed).address,null);
  assert.equal(readPublishedChartsSeller({...undisclosed,VETO_CHARTS_SELLER_TYPE:"company"}),null);
  assert.equal(readPublishedChartsSeller({...approved,VETO_CHARTS_SELLER_ADDRESS_DISCLOSURE:"approved-address"}),null);
  const disclosed={...approved,VETO_CHARTS_SELLER_ADDRESS_DISCLOSURE:"approved-address",
    VETO_CHARTS_SELLER_APPROVED_PUBLIC_ADDRESS:"Public service address"};
  assert.equal(readPublishedChartsSeller(disclosed).address,"Public service address");
  assert.deepEqual(chartsApprovedSaleCountries({VETO_CHARTS_APPROVED_SALE_COUNTRIES:"AM, GB,AM"}),["AM","GB"]);
  assert.deepEqual(chartsApprovedSaleCountries({VETO_CHARTS_APPROVED_SALE_COUNTRIES:"AM,*"}),[]);
  const globalCountries=chartsApprovedSaleCountries({VETO_CHARTS_GLOBAL_CHECKOUT_ENABLED:"true"});
  assert.equal(globalCountries.length,249);
  for(const country of ["US","GB","AE","RU","AM","CA","CH","AU","NZ","KZ"])
    assert.ok(globalCountries.includes(country),country);
  assert.equal(new Set(globalCountries).size,249);
  assert.deepEqual(chartsApprovedSaleCountries({VETO_CHARTS_GLOBAL_CHECKOUT_ENABLED:"false"}),[]);
});

test("billing writes accept Render TLS termination for the matching first-party origin",(t)=>{
  const previous=process.env.RENDER_SERVICE_ID;
  t.after(()=>{
    if(previous===undefined)delete process.env.RENDER_SERVICE_ID;
    else process.env.RENDER_SERVICE_ID=previous;
  });
  const origin="https://vetointelligence.com";
  const request=(url,headers={origin})=>new Request(url+"/api/vc-billing/checkout",{method:"POST",headers});
  const proxied="http://vetointelligence.com";
  process.env.RENDER_SERVICE_ID="different-service";
  assert.equal(permittedBillingWrite(request(proxied,{origin,"x-forwarded-proto":"https"})),false);
  assert.equal(permittedBillingWrite(request(origin)),true);
  process.env.RENDER_SERVICE_ID="srv-dbqctpl6e07s73eri20g";
  assert.equal(permittedBillingWrite(request(proxied,{origin,"x-forwarded-proto":"https"})),true);
  assert.equal(permittedBillingWrite(request(proxied)),true);
  assert.equal(permittedBillingWrite(request(proxied,{origin,"x-forwarded-proto":"http"})),false);
  assert.equal(permittedBillingWrite(request(proxied,{})),false);
  assert.equal(permittedBillingWrite(request(proxied,{origin:"https://www.vetointelligence.com"})),false);
  assert.equal(permittedBillingWrite(request(proxied,{origin:"https://different.example"})),false);
  assert.equal(permittedBillingWrite(request("http://veto-charts-live.onrender.com")),false);
});

test("valid NOWPayments IPN signature uses Charts-only HMAC-SHA512",()=>{
  assert.equal(verifyChartsIpnSignature(payload,signed,secret),true);
  assert.equal(verifyChartsIpnSignature({...payload,payment_status:"waiting"},signed,secret),false);
  assert.equal(verifyChartsIpnSignature(payload,signed,"another-separate-secret-that-is-different"),false);
  assert.equal(verifyChartsIpnSignature(payload,"x",secret),false);
  assert.equal(verifyChartsIpnSignature(payload,null,secret),false);
  assert.equal(verifyChartsIpnSignature(payload,signed,""),false);
});

test("nested payload signatures are canonical regardless of object key order",()=>{
  const nested={z:[{b:2,a:1}],a:"1"};
  const signature=createHmac("sha512",secret).update('{"a":"1","z":[{"a":1,"b":2}]}').digest("hex");
  assert.equal(verifyChartsIpnSignature(nested,signature,secret),true);
});

test("merchant launch needs both reviewed code and explicit Render flag plus exact Charts project credentials",()=>{
  const env={
    VETO_CHARTS_PAYMENTS_ENABLED:"true",
    VETO_CHARTS_SUPABASE_URL:"https://zomtqhwbkzvgbaxfzxvs.supabase.co",
    VETO_CHARTS_SUPABASE_SECRET_KEY:"test-secret-only-for-unit-tests",
    VETO_CHARTS_NOWPAYMENTS_API_KEY:"test-merchant-api-key",
    VETO_CHARTS_NOWPAYMENTS_IPN_SECRET:secret,
  };
  assert.equal(chartsPaymentsConfigured({...env,VETO_CHARTS_PAYMENTS_ENABLED:"false"}),false);
  assert.equal(chartsPaymentsConfigured({...env,VETO_CHARTS_PAYMENTS_ENABLED:""}),false);
  assert.equal(chartsPaymentsConfigured({...env,VETO_CHARTS_NOWPAYMENTS_API_KEY:""}),false);
  assert.equal(chartsPaymentsConfigured({...env,VETO_CHARTS_NOWPAYMENTS_IPN_SECRET:""}),false);
  assert.equal(chartsPaymentsConfigured({...env,VETO_CHARTS_SUPABASE_SECRET_KEY:""}),false);
  assert.equal(chartsPaymentsConfigured({...env,VETO_CHARTS_SUPABASE_URL:"https://example.supabase.co"}),false);
  // This is a pure configuration predicate. No real charge or provider API call.
  assert.equal(chartsPaymentsConfigured(env),true);
});

test("signed callback URL never derives from attacker Host or preview domain",()=>{
  assert.equal(chartsIpnCallbackUrl("https://vetointelligence.com"),
    "https://vetointelligence.com/api/vc-billing/nowpayments/ipn");
  for(const origin of [
    "http://vetointelligence.com","https://preview.onrender.com",
    "https://vetointelligence.com.evil.com","https://vetointelligence.com:443",
    "https://vetointelligence.com/redirect","https://evil.com@vetointelligence.com",
  ])assert.equal(chartsIpnCallbackUrl(origin),null,origin);
});
