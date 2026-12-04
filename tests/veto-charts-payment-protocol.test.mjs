import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  CHARTS_PAYMENT_STATES,chartsFixedPriceCents,isChartsPaymentState,
  parseUsdCents,validChartsPaymentTransition,verifyChartsProviderReceipt,
  maySettleChartsPayment,nextChartsPaidThrough,
} from "../src/domain/veto-charts-payment-protocol.ts";

const expected={
  orderId:"vc_pro_monthly_11111111-1111-4111-8111-111111111111",
  providerPaymentId:"123456789",
  plan:"PRO",
  cycle:"monthly",
  priceUsdCents:4900,
  priceCurrency:"usd",
  payCurrency:"usdttrc20",
  payAmount:"49.07",
  state:"waiting",
};
const settlement={ipnSignatureVerified:true,receiptFetchedServerSide:true};
const settlementReady=(verification)=>maySettleChartsPayment(verification,settlement);

const provider={
  order_id:expected.orderId,
  payment_id:expected.providerPaymentId,
  price_currency:"usd",
  price_amount:49,
  pay_currency:"usdttrc20",
  pay_amount:"49.070",
  actually_paid:49.07,
  payment_status:"finished",
};

test("only quoted server plan prices are eligible, never institutional $99",()=>{
  assert.equal(chartsFixedPriceCents("PLUS","monthly"),1900);
  assert.equal(chartsFixedPriceCents("PLUS","annual"),19000);
  assert.equal(chartsFixedPriceCents("PRO","monthly"),4900);
  assert.equal(chartsFixedPriceCents("PRO","annual"),49000);
  assert.equal(chartsFixedPriceCents("RESEARCH","monthly"),19900);
  assert.equal(chartsFixedPriceCents("RESEARCH","annual"),199000);
});

test("USD parser rejects fractional-cent tricks, values out of bound and NaN",()=>{
  for(const [raw,cents] of [[49,4900],["49.00",4900],["49.00000000",4900],["0.01",1],["0",0]]){
    assert.equal(parseUsdCents(raw),cents);
  }
  for(const raw of ["48.999","49.001","49.00000001",-1,NaN,Infinity,null,undefined,"$49","1e2","99999999","abc"]){
    assert.equal(parseUsdCents(raw),null,String(raw));
  }
});

test("full provider-fetched paid receipt is required before considering access",()=>{
  const result=verifyChartsProviderReceipt(expected,provider);
  assert.deepEqual(result,{ok:true,state:"finished"});
  assert.equal(settlementReady(result),true);
});

test("a finished invoice cannot activate an underpayment, missing amount or changed quote",()=>{
  for(const actually_paid of [null,undefined,0,"49.069999999999999999"," 49.07","-49.08"]){
    assert.deepEqual(verifyChartsProviderReceipt(expected,{...provider,actually_paid}),
      {ok:false,reason:"PROVIDER_AMOUNT_NOT_PAID"});
  }
  assert.deepEqual(verifyChartsProviderReceipt(expected,{...provider,pay_amount:48.9}),
    {ok:false,reason:"PROVIDER_QUOTE_MISMATCH"});
  assert.equal(verifyChartsProviderReceipt(expected,{...provider,actually_paid:"49.070000000000000001"}).ok,true);
  assert.deepEqual(verifyChartsProviderReceipt(expected,{...provider,payment_id:Number.MAX_SAFE_INTEGER+1}),
    {ok:false,reason:"PROVIDER_PAYMENT_ID_MISMATCH"});
});

test("signature alone or provider receipt alone cannot authorize settlement",()=>{
  const verified=verifyChartsProviderReceipt(expected,provider);
  assert.equal(maySettleChartsPayment(verified,{ipnSignatureVerified:false,receiptFetchedServerSide:true}),false);
  assert.equal(maySettleChartsPayment(verified,{ipnSignatureVerified:true,receiptFetchedServerSide:false}),false);
  assert.equal(maySettleChartsPayment(verified,{ipnSignatureVerified:false,receiptFetchedServerSide:false}),false);
  assert.equal(maySettleChartsPayment(verified,{ipnSignatureVerified:true,receiptFetchedServerSide:true}),true);
});

test("provider receipts are bound to original identity, coin, currency, and price",()=>{
  const cases=[
    [{...provider,order_id:"veto_pro_monthly_foreign"},"ORDER_ID_MISMATCH"],
    [{...provider,payment_id:"0000000"},"PROVIDER_PAYMENT_ID_MISMATCH"],
    [{...provider,price_currency:"eur"},"PRICE_CURRENCY_MISMATCH"],
    [{...provider,pay_currency:"usdterc20"},"PAY_CURRENCY_MISMATCH"],
    [{...provider,price_amount:19},"PROVIDER_PRICE_MISMATCH"],
    [{...provider,price_amount:"48.999"},"PROVIDER_PRICE_MISMATCH"],
    [{...provider,payment_status:"success"},"INVALID_PROVIDER_STATE"],
  ];
  for(const [receipt,reason] of cases){
    assert.deepEqual(verifyChartsProviderReceipt(expected,receipt),{ok:false,reason});
  }
  assert.deepEqual(
    verifyChartsProviderReceipt({...expected,priceUsdCents:1900},provider),
    {ok:false,reason:"SERVER_PRICE_MISMATCH"},
  );
});

test("an invalid stored provider reference never validates even when a receipt matches",()=>{
  assert.deepEqual(
    verifyChartsProviderReceipt({...expected,orderId:"veto_pro_monthly_11111111-1111-4111-8111-111111111111"},provider),
    {ok:false,reason:"INVALID_STORED_CHARTS_ORDER"},
  );
  assert.deepEqual(
    verifyChartsProviderReceipt({...expected,providerPaymentId:""},provider),
    {ok:false,reason:"INVALID_STORED_PROVIDER_ID"},
  );
  assert.deepEqual(
    verifyChartsProviderReceipt({...expected,payCurrency:"unapprovedtoken"},provider),
    {ok:false,reason:"INVALID_STORED_PAY_CURRENCY"},
  );
});

test("a callback with intermediate states or partial payment never grants access",()=>{
  for(const state of ["waiting","confirming","confirmed","sending","partially_paid","expired","failed"]){
    const status=verifyChartsProviderReceipt(expected,{...provider,payment_status:state});
    assert.equal(status.ok,true,state);
    assert.equal(settlementReady(status),false,state);
  }
});

test("payment states cannot roll back from finished or terminal errors",()=>{
  for(const state of CHARTS_PAYMENT_STATES)assert.equal(isChartsPaymentState(state),true);
  assert.equal(isChartsPaymentState("paid"),false);
  assert.equal(validChartsPaymentTransition("waiting","finished"),true);
  assert.equal(validChartsPaymentTransition("finished","waiting"),false);
  assert.equal(validChartsPaymentTransition("finished","confirmed"),false);
  assert.equal(validChartsPaymentTransition("finished","refunded"),true);
  assert.equal(validChartsPaymentTransition("expired","finished"),false);
  assert.equal(validChartsPaymentTransition("failed","finished"),false);
  assert.equal(settlementReady(
    verifyChartsProviderReceipt({...expected,state:"expired"},provider),
  ),false);
  assert.equal(settlementReady(
    verifyChartsProviderReceipt({...expected,state:"finished"},{...provider,payment_status:"refunded"}),
  ),false);
});

test("UTC billing periods clamp month-end and preserve annual leap-day durations",()=>{
  assert.equal(nextChartsPaidThrough("2027-01-31T12:30:00.000Z","monthly"),"2027-02-28T12:30:00.000Z");
  assert.equal(nextChartsPaidThrough("2028-01-31T12:30:00.000Z","monthly"),"2028-02-29T12:30:00.000Z");
  assert.equal(nextChartsPaidThrough("2028-02-29T12:30:00.000Z","annual"),"2029-02-28T12:30:00.000Z");
  assert.equal(nextChartsPaidThrough("invalid","monthly"),null);
});

test("schema review requires RLS, read-only owner access and service-only provider events",()=>{
  // Static file contract is NOT a substitute for applying and DB testing migrations.
  const sql=readFileSync(new URL("../docs/sql/VETO_CHARTS_COMMERCE_SCHEMA_PREVIEW.sql",import.meta.url),"utf8");
  assert.match(sql,/NOT A MIGRATION/);
  for(const table of ["vc_billing_orders","vc_billing_memberships","vc_billing_events","vc_billing_founding_seats"]){
    assert.ok(sql.includes("create table if not exists public."+table),table);
    assert.ok(sql.includes("alter table public."+table+" enable row level security"),table);
    assert.ok(sql.includes("revoke all on table public."+table+" from public, anon, authenticated"),table);
  }
  assert.ok(!sql.includes("grant insert on table public.vc_billing_orders to authenticated"));
  assert.ok(!sql.includes("grant update on table public.vc_billing_orders to authenticated"));
  assert.match(sql,/seat_number between 1 and 100/);
});
