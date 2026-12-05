import test from "node:test";
import assert from "node:assert/strict";
import {packPriceCents,packOrderId,verifyUhiPackReceipt,UHI_PACK_POLICY_REVISION} from "../src/domain/veto-uhi-pack-payment.ts";
const owner="12345678-1234-4123-8123-123456789abc",other="12345678-1234-4123-8123-123456789abd";
const id=packOrderId(1000,owner);
const order={user_id:owner,order_id:id,credits:1000,policy_revision:UHI_PACK_POLICY_REVISION,provider:"NOWPAYMENTS",price_currency:"usd",price_usd_cents:399,pay_currency:"usdttrc20",pay_amount:"3.99",provider_payment_id:"123",status:"waiting"};
const receipt={order_id:id,payment_id:"123",price_currency:"usd",price_amount:"3.99",pay_currency:"usdttrc20",pay_amount:"3.99",actually_paid:"3.99",payment_status:"finished"};
const checks={ipnSignatureVerified:true,receiptFetchedServerSide:true};
const verify=(o=order,r=receipt,c=checks,a=owner)=>verifyUhiPackReceipt(a,o,r,c);
test("fixed pack catalogue",()=>{
 for(const [n,c] of [[1000,399],[5000,1500],[10000,2900],[25000,6900]])assert.equal(packPriceCents(n),c);
 for(const n of [0,999,1001,"1000",NaN,true,null])assert.equal(packPriceCents(n),null);
 assert.equal(packOrderId(1000,"bad"),null);
});
test("exact verified pack proof",()=>{
 assert.deepEqual(verify(),{ok:true,proof:{owner,orderId:id,credits:1000,priceCents:399,policyRevision:UHI_PACK_POLICY_REVISION,provider:"NOWPAYMENTS",providerPaymentId:"123",state:"finished"}});
});
test("requires trusted receipt and signed notification",()=>{
 for(const c of [{},{...checks,ipnSignatureVerified:1},{...checks,receiptFetchedServerSide:false},null])assert.equal(verify(order,receipt,c).ok,false);
});
test("owner mismatch and malformed identity",()=>{
 assert.equal(verify(order,receipt,checks,other).ok,false);
 assert.equal(verify({...order,user_id:other}).ok,false);
 assert.equal(verify(order,receipt,checks,"invalid").ok,false);
});
test("SKU policy and product namespace cannot be substituted",()=>{
 for(const patch of [{credits:5000},{policy_revision:"old"},{provider:"other"},{price_usd_cents:400},{order_id:"vc_pro_monthly_"+owner},{pay_currency:"usdc"}])assert.equal(verify({...order,...patch}).ok,false);
});
test("exact receipt identifiers and price",()=>{
 for(const patch of [{order_id:"vc_pro_monthly_"+owner},{payment_id:"124"},{price_amount:"3.98"},{price_amount:"3.991"},{price_currency:"eur"},{pay_currency:"btc"},{pay_amount:"4"}])assert.equal(verify(order,{...receipt,...patch}).ok,false);
});
test("underpayment and malformed crypto amount denied",()=>{
 for(const actually_paid of ["3.989999999999999999","0","-1","1e9",null])assert.equal(verify(order,{...receipt,actually_paid}).ok,false);
 assert.equal(verify(order,{...receipt,actually_paid:"4.00"}).ok,true);
});
test("only eligible settled transitions",()=>{
 for(const status of ["created","expired","failed","refunded"])assert.equal(verify({...order,status}).ok,false);
 for(const payment_status of ["confirmed","partially_paid","wrong_asset_confirmed","waiting"])assert.equal(verify(order,{...receipt,payment_status}).ok,false);
 assert.equal(verify({...order,status:"finished"}).ok,true);
});
test("verified refund before or after local settlement, same binding, no reactivation",()=>{
 const refund={...receipt,payment_status:"refunded",actually_paid:undefined};
 assert.equal(verify(order,refund).proof?.state,"refunded");
 assert.equal(verify({...order,status:"created"},refund).proof?.state,"refunded");
 assert.equal(verify({...order,status:"failed"},refund).ok,false);
 assert.equal(verify({...order,status:"finished"},refund).proof?.state,"refunded");
 assert.equal(verify({...order,status:"refunded"},refund).proof?.state,"refunded");
 assert.equal(verify({...order,status:"finished"},{...refund,payment_id:"987"}).ok,false);
 assert.equal(verify({...order,status:"refunded"}).ok,false);
});
test("state coercion never grants a candidate",()=>{
 assert.equal(verify({...order,status:["waiting"]}).ok,false);
 assert.equal(verify({...order,status:{toString:()=> "waiting"}}).ok,false);
});
