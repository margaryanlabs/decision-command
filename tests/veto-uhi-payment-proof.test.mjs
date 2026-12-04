import test from "node:test";
import assert from "node:assert/strict";
import {projectUhiPaymentProof,resolveUhiCurrentPayment} from "../src/domain/veto-uhi-payment-proof.ts";
const owner="12345678-1234-4123-8123-123456789abc";
const other="12345678-1234-4123-8123-123456789abd";
const id="vc_pro_monthly_12345678-1234-4123-8123-123456789abe";
const from="2026-12-01T00:00:00Z",until="2027-01-01T00:00:00Z";
const now=Date.parse("2026-12-04T00:00:00Z");
const m={user_id:owner,plan_code:"PRO",source_order_id:id,billing_cycle:"monthly",status:"active",active_from:from,active_until:until};
const o={user_id:owner,order_id:id,plan_code:"PRO",billing_cycle:"monthly",status:"finished",price_currency:"usd",price_usd_cents:4900,provider:"NOWPAYMENTS",pay_currency:"usdttrc20",pay_amount:"49",provider_payment_id:"123",completed_at:from,paid_period_from:from,paid_period_until:until};
const e={order_id:id,provider_payment_id:"123",state:"finished",payload_sha256:"a".repeat(64)};
test("exact paid monthly proof",()=>{
 assert.deepEqual(projectUhiPaymentProof(owner,m,o,e,now),{owner,plan:"PRO",orderId:id,periodFromMs:Date.parse(from),periodUntilMs:Date.parse(until)});
});
test("denies foreign owner or order and missing event",()=>{
 assert.equal(projectUhiPaymentProof(other,m,o,e,now),null);
 assert.equal(projectUhiPaymentProof(owner,m,{...o,user_id:other},e,now),null);
 assert.equal(projectUhiPaymentProof(owner,m,o,null,now),null);
 assert.equal(projectUhiPaymentProof(owner,m,o,{...e,provider_payment_id:"456"},now),null);
});
test("denies unconfirmed payment or incorrect price",()=>{
 for(const patch of [{status:"refunded"},{status:"confirmed"},{price_usd_cents:1900},{pay_amount:"0"},{price_currency:"eur"}])
  assert.equal(projectUhiPaymentProof(owner,m,{...o,...patch},e,now),null);
});
test("denies expired, future or unsupported lifecycle",()=>{
 assert.equal(projectUhiPaymentProof(owner,m,o,e,Date.parse(until)),null);
 assert.equal(projectUhiPaymentProof(owner,m,{...o,paid_period_from:"2026-12-05T00:00:00Z"},e,now),null);
 assert.equal(projectUhiPaymentProof(owner,{...m,status:"revoked"},o,e,now),null);
 assert.equal(projectUhiPaymentProof(owner,{...m,billing_cycle:"annual"},o,e,now),null);
 assert.equal(projectUhiPaymentProof(owner,{...m,status:"legacy"},o,e,now),null);
});
test("cancel at period end preserves valid current proof",()=>{
 assert.equal(projectUhiPaymentProof(owner,{...m,status:"cancel_at_period_end"},o,e,now)?.plan,"PRO");
});

test("prepaid future renewal does not hide current period",()=>{
 const futureId="vc_pro_monthly_12345678-1234-4123-8123-123456789abf";
 const membership={...m,source_order_id:futureId,active_until:"2027-02-01T00:00:00Z"};
 assert.equal(resolveUhiCurrentPayment(owner,membership,[o],[e],now)?.orderId,id);
});
test("overlapping current orders and refund events fail closed",()=>{
 assert.equal(resolveUhiCurrentPayment(owner,m,[o,{...o}],[e],now),null);
 assert.equal(resolveUhiCurrentPayment(owner,m,[o],[e,{...e,state:"refunded"}],now),null);
 assert.equal(resolveUhiCurrentPayment(owner,m,[o],[{...e,state:"confirmed"}],now),null);
});
test("current candidate never bypasses owner or membership status",()=>{
 assert.equal(resolveUhiCurrentPayment(other,m,[o],[e],now),null);
 assert.equal(resolveUhiCurrentPayment(owner,{...m,status:"revoked"},[o],[e],now),null);
 assert.equal(resolveUhiCurrentPayment(owner,m,[o],[e],Date.parse(until)),null);
});

test("requires persisted NOWPayments identity and verified event digest",()=>{
 assert.equal(projectUhiPaymentProof(owner,m,{...o,provider:"other"},e,now),null);
 assert.equal(projectUhiPaymentProof(owner,m,{...o,provider:undefined},e,now),null);
 for(const payload_sha256 of [undefined,"bad","A".repeat(64)])
  assert.equal(projectUhiPaymentProof(owner,m,o,{...e,payload_sha256},now),null);
});
test("bounded existence evidence rejects any matched refund",()=>{
 assert.equal(resolveUhiCurrentPayment(owner,m,[o],[e,{...e,state:"refunded",payload_sha256:"b".repeat(64)}],now),null);
 assert.equal(resolveUhiCurrentPayment(owner,m,[o],[e],now)?.orderId,id);
});
