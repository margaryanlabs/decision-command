import test from 'node:test';
import assert from 'node:assert/strict';
import {packEvidenceDigest as digest} from '../src/lib/veto-uhi-pack-evidence.server.ts';
const owner='12345678-1234-4123-8123-123456789abc';
const proof={owner,orderId:'uhi_pack_1000_'+owner,credits:1000,priceCents:399,
 policyRevision:'uhi-pack-20261204-v1',provider:'NOWPAYMENTS',providerPaymentId:'123',state:'finished'};
const quote='3990000000000000000';
const compute=(p=proof,c='usdttrc20',q=quote,a=quote)=>digest(p,c,q,a);
test('stable SHA-256 and ignores extra metadata',()=>{
 const h=compute();assert.match(h,/^[0-9a-f]{64}$/);
 assert.equal(compute({...proof,updated_at:'later',secret:'ignored'}),h);
 assert.equal(compute(Object.fromEntries(Object.entries(proof).reverse())),h);
});
test('binds owner, order, price, credits, merchant identity, currency and exact amount',()=>{
 const h=compute();const other=owner.slice(0,-1)+'d';
 for(const p of [{owner:other},{orderId:'uhi_pack_1000_'+other},
  {credits:5000,orderId:'uhi_pack_5000_'+owner},{priceCents:400},{providerPaymentId:'124'}]) {
  const changed=compute({...proof,...p});assert.match(changed,/^[0-9a-f]{64}$/);assert.notEqual(changed,h);
 }
 assert.notEqual(compute(proof,'usdterc20'),h);
 assert.notEqual(compute(proof,'usdttrc20','3980000000000000000'),h);
 assert.notEqual(compute(proof,'usdttrc20',quote,'3990000000000000001'),h);
});
test('refund digest distinct and stable without payment amount',()=>{
 const r={...proof,state:'refunded'};
 const h=digest(r,'usdttrc20',quote,null);assert.match(h,/^[0-9a-f]{64}$/);assert.notEqual(h,compute());
 assert.equal(digest(r,'usdttrc20',quote,null),h);
 assert.equal(compute(r),null);
});
test('reject underpay at one atomic unit',()=>assert.equal(compute(proof,'usdttrc20',quote,'3989999999999999999'),null));
test('reject noncanonical or numeric atomic amounts',()=>{
 for(const v of [0,1,1n,null,'0','01','1.2','1e9','-1',' 1','1'.repeat(51)]) {
  assert.equal(compute(proof,'usdttrc20',v),null);assert.equal(compute(proof,'usdttrc20',quote,v),null);
 }
});
test('reject malformed proof and unsupported currency',()=>{
 for(const p of [{owner:'bad'},{orderId:'vc_pro_monthly_'+owner},{credits:0},{credits:1.5},
  {priceCents:NaN},{providerPaymentId:123},{providerPaymentId:'0123'},{provider:'other'},
  {policyRevision:'old'},{state:'waiting'}]) assert.equal(compute({...proof,...p}),null);
 assert.equal(compute(proof,'usdc'),null);assert.equal(compute(null),null);
});
