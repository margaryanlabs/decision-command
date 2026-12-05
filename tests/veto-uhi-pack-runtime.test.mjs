import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {settlePackMerchantEvent as settle} from '../src/lib/veto-uhi-pack-merchant.server.ts';
const owner='12345678-1234-4123-8123-123456789abc',id='uhi_pack_1000_'+owner;
const secret='fixture-only-merchant-key';
function fixture(status='finished'){
 const payload={order_id:id,payment_id:'123',payment_status:status};
 const signature=createHmac('sha512',secret).update(JSON.stringify(Object.fromEntries(Object.entries(payload).sort(([a],[b])=>a.localeCompare(b))))).digest('hex');
 const env={VETO_UHI_PACK_EVIDENCE_ENABLED:'true',VETO_UHI_PACK_SETTLEMENT_ENABLED:'true',VETO_UHI_PACK_IPN_SECRET:secret};
 const input={env,payload,signature,readOrder:async()=>({user_id:owner,order_id:id,credits:1000,policy_revision:'uhi-pack-20261204-v1',provider:'NOWPAYMENTS',price_currency:'usd',price_usd_cents:399,pay_currency:'usdttrc20',pay_amount:'3.99',provider_payment_id:'123',status:'waiting'}),fetchReceipt:async()=>({order_id:id,payment_id:'123',price_currency:'usd',price_amount:'3.99',pay_currency:'usdttrc20',pay_amount:'3.99',actually_paid:'3.99',payment_status:status})};
 const calls=[];
 const transaction=async work=>work({query:async(sql,params)=>{calls.push([sql,params]);return {rows:[{outcome:status==='finished'?'granted_new':'refund_recorded'}]};}});
 return {input,env,calls,transaction};
}
test('exact parameterized verified evidence reaches transaction',async()=>{
 const f=fixture();assert.deepEqual(await settle(f.input,f.transaction),{state:'GRANTED'});
 assert.equal(f.calls.length,1);const [sql,p]=f.calls[0];assert.match(sql,/apply_pack_terminal_evidence\(\$1::uuid/);assert.equal(p.length,11);assert.match(p[4],/^[0-9a-f]{64}$/);
 assert.deepEqual(p.slice(0,4),[owner,id,'123','finished']);assert.deepEqual(p.slice(5),[1000,399,'uhi-pack-20261204-v1','usdttrc20','3990000000000000000','3990000000000000000']);
});
test('refund binds null paid units',async()=>{const f=fixture('refunded');assert.equal((await settle(f.input,f.transaction)).state,'REFUND_RECORDED');assert.equal(f.calls[0][1][10],null);});
test('disabled or bad signature never enters transaction',async()=>{const f=fixture();delete f.env.VETO_UHI_PACK_SETTLEMENT_ENABLED;assert.equal((await settle(f.input,f.transaction)).state,'DISABLED');f.env.VETO_UHI_PACK_SETTLEMENT_ENABLED='true';assert.equal((await settle({...f.input,signature:'bad'},f.transaction)).state,'DENIED');assert.equal(f.calls.length,0);});
test('unknown or mismatched DB result fails closed',async()=>{const f=fixture();for(const rows of [[],[{outcome:'unknown'}],[{outcome:'refund_recorded'}],[{outcome:'granted_new'},{outcome:'granted_new'}]])assert.equal((await settle(f.input,async work=>work({query:async()=>({rows})}))).state,'RECONCILE');});
test('lost commit acknowledgement reconciles without retry',async()=>{const f=fixture();let count=0;assert.equal((await settle(f.input,async work=>{count++;await f.transaction(work);throw Error('commit unknown');})).state,'RECONCILE');assert.equal(count,1);assert.equal(f.calls.length,1);});
test('flag loss before SQL prevents write',async()=>{const f=fixture();assert.equal((await settle(f.input,async work=>{delete f.env.VETO_UHI_PACK_SETTLEMENT_ENABLED;return f.transaction(work);})).state,'DISABLED');assert.equal(f.calls.length,0);});
test('flag loss after grant throws inside transaction callback',async()=>{const f=fixture();let rejected=false;const result=await settle(f.input,async work=>{try{return await work({query:async()=>{delete f.env.VETO_UHI_PACK_SETTLEMENT_ENABLED;return {rows:[{outcome:'granted_new'}]};}});}catch(e){rejected=true;throw e;}});assert.equal(result.state,'RECONCILE');assert.equal(rejected,true);});
test('refund already recorded is not rolled back on flag loss',async()=>{const f=fixture('refunded');assert.equal((await settle(f.input,async work=>work({query:async()=>{delete f.env.VETO_UHI_PACK_SETTLEMENT_ENABLED;return {rows:[{outcome:'refund_recorded'}]};}}))).state,'REFUND_RECORDED');});
