import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {preparePackMerchantEvidence as prepare} from '../src/lib/veto-uhi-pack-merchant.server.ts';
const owner='12345678-1234-4123-8123-123456789abc',id='uhi_pack_1000_'+owner;
const secret='fixture-only-merchant-key';
const order={user_id:owner,order_id:id,credits:1000,policy_revision:'uhi-pack-20261204-v1',provider:'NOWPAYMENTS',price_currency:'usd',price_usd_cents:399,pay_currency:'usdttrc20',pay_amount:'3.99',provider_payment_id:'123',status:'waiting'};
const receipt={order_id:id,payment_id:'123',price_currency:'usd',price_amount:'3.99',pay_currency:'usdttrc20',pay_amount:'3.99',actually_paid:'3.99',payment_status:'finished'};
const event={order_id:id,payment_id:'123',payment_status:'finished'};
const sign=p=>createHmac('sha512',secret).update(JSON.stringify(Object.fromEntries(Object.entries(p).sort(([a],[b])=>a.localeCompare(b))))).digest('hex');
function fixture(){
 const calls=[],env={VETO_UHI_PACK_EVIDENCE_ENABLED:'true',VETO_UHI_PACK_IPN_SECRET:secret};
 const input={env,payload:event,signature:sign(event),readOrder:async x=>{calls.push(['order',x]);return order;},fetchReceipt:async x=>{calls.push(['receipt',x]);return receipt;}};
 return {calls,env,input};
}
test('valid signed event plus independently read exact receipt',async()=>{
 const f=fixture(),r=await prepare(f.input);assert.equal(r.state,'VERIFIED_CANDIDATE');assert.match(r.digest,/^[0-9a-f]{64}$/);assert.equal(r.proof.owner,owner);assert.deepEqual(f.calls,[['order',id],['receipt','123']]);
});
test('default off and missing secret never read anything',async()=>{
 const f=fixture();f.env.VETO_UHI_PACK_EVIDENCE_ENABLED='false';assert.equal((await prepare(f.input)).state,'DISABLED');f.env.VETO_UHI_PACK_EVIDENCE_ENABLED='true';delete f.env.VETO_UHI_PACK_IPN_SECRET;assert.equal((await prepare(f.input)).state,'UNAVAILABLE');assert.deepEqual(f.calls,[]);
});
test('invalid signature and altered event denied before reads',async()=>{
 const f=fixture();assert.equal((await prepare({...f.input,signature:'0'.repeat(128)})).state,'DENIED');assert.equal((await prepare({...f.input,payload:{...event,payment_id:'456'}})).state,'DENIED');assert.deepEqual(f.calls,[]);
});
test('cross-product signed event denied',async()=>{
 const f=fixture(),p={...event,order_id:'vc_pro_monthly_'+owner};assert.equal((await prepare({...f.input,payload:p,signature:sign(p)})).state,'DENIED');assert.deepEqual(f.calls,[]);
});
test('order mismatch never fetches receipt',async()=>{
 const f=fixture();assert.equal((await prepare({...f.input,readOrder:async()=>({...order,provider_payment_id:'456'})})).state,'DENIED');assert.deepEqual(f.calls,[]);
});
test('independent receipt mismatch or underpay denied',async()=>{
 const f=fixture();for(const patch of [{payment_id:'456'},{actually_paid:'3.989999999999999999'},{pay_currency:'btc'},{price_amount:'4.00'}])assert.equal((await prepare({...f.input,fetchReceipt:async()=>({...receipt,...patch})})).state,'DENIED');
});
test('lossy number and conflicting status require reconciliation',async()=>{
 const f=fixture();for(const patch of [{actually_paid:3.99},{pay_amount:3.99},{price_amount:3.99},{payment_status:'refunded'}])assert.equal((await prepare({...f.input,fetchReceipt:async()=>({...receipt,...patch})})).state,'RECONCILE');
});
test('refund event never accepts stale finished response',async()=>{
 const f=fixture(),p={...event,payment_status:'refunded'};const input={...f.input,payload:p,signature:sign(p)};assert.equal((await prepare(input)).state,'RECONCILE');const r=await prepare({...input,fetchReceipt:async()=>({...receipt,payment_status:'refunded'})});assert.equal(r.state,'VERIFIED_CANDIDATE');assert.equal(r.proof.state,'refunded');
});
test('feature switch loss before receipt read blocks continuation',async()=>{
 const f=fixture();assert.equal((await prepare({...f.input,readOrder:async()=>{f.env.VETO_UHI_PACK_EVIDENCE_ENABLED='false';return order;}})).state,'DISABLED');assert.deepEqual(f.calls,[]);
});
test('feature switch loss during receipt read or I/O failure fails closed',async()=>{
 const f=fixture();assert.equal((await prepare({...f.input,fetchReceipt:async()=>{f.env.VETO_UHI_PACK_EVIDENCE_ENABLED='false';return receipt;}})).state,'DISABLED');f.env.VETO_UHI_PACK_EVIDENCE_ENABLED='true';assert.equal((await prepare({...f.input,fetchReceipt:async()=>{throw Error('unavailable');}})).state,'UNAVAILABLE');
});
