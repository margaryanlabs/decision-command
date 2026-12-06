import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createIdentityController} from './identity.mjs';
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const candidate=id=>({access_token:'token-'+id,refresh_token:'refresh-'+id,user:{id},expires_at:4102444800});
const owner=id=>({data:{user:{id}}});
const session=id=>({data:{session:candidate(id)}});
const response=(status,data)=>({status,json:async()=>data});
const receipt=(url)=>url.includes('membership')?response(200,{ok:true,ready:true,tier:'FREE',active:false,recurring:false,membership:null}):response(200,{code:'AUTHORIZED',scope:'dialogue'});
function fixture(getUser){
 const calls=[];
 const auth={verifyOtp:async({email})=>session(email[0]),getUser,signOut:async()=>({}),refreshSession:async()=>session('a')};
 const c=createIdentityController(auth,async(url,opts)=>{calls.push({url,token:opts.headers.Authorization});return opts.method==='POST'?response(200,{ok:true}):receipt(url)});
 return {c,auth,calls};
}
test('owner verification has a deadline even when the provider ignores cancellation',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {c,calls}=fixture(()=>new Promise(()=>{}));
 const p=c.verify('a@example.com','123456');await turn();t.mock.timers.tick(10000);
 assert.equal((await p).state,'unavailable');assert.equal(c.hasSession(),false);assert.equal(calls.length,0);
});
test('logout retires a stalled owner verification before entitlement reads',async()=>{
 let release;const {c,calls}=fixture(()=>new Promise(resolve=>{release=resolve}));
 const p=c.verify('a@example.com','123456');await turn();await c.signOut();
 assert.equal((await p).state,'superseded');release(owner('a'));await turn();assert.equal(c.hasSession(),false);assert.equal(calls.length,0);
});
test('new account retires old owner read without forwarding the old token',async()=>{
 let release;const {c,calls}=fixture(token=>token==='token-a'?new Promise(resolve=>{release=resolve}):owner('b'));
 const old=c.verify('a@example.com','123456');await turn();assert.equal((await c.verify('b@example.com','123456')).state,'verified');
 assert.equal((await old).state,'superseded');release(owner('a'));await turn();
 assert.equal((await c.aiRequest('dialogue_list',{})).state,'received');assert.equal(calls.length,3);assert.ok(calls.every(x=>x.token==='Bearer token-b'));
});
test('late sign-out response does not announce logout of a newer controller session',async()=>{
 let release;const {c,auth}=fixture(token=>owner(token.slice(-1)));await c.verify('a@example.com','123456');
 auth.signOut=()=>new Promise(resolve=>{release=resolve});const old=c.signOut();assert.equal(c.hasSession(),false);
 assert.equal((await c.verify('b@example.com','123456')).state,'verified');release({});assert.equal((await old).state,'superseded');assert.equal(c.hasSession(),true);
});
test('renewal owner check is bounded and failed renewal never restores old access',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let checks=0;
 const {c,calls}=fixture(()=>++checks===1?owner('a'):new Promise(()=>{}));
 assert.equal((await c.verify('a@example.com','123456')).state,'verified');const pending=c.renewSession();await turn();assert.equal(c.isRenewing(),true);
 t.mock.timers.tick(10000);assert.equal((await pending).state,'signed-out');assert.equal(c.isRenewing(),false);assert.equal(c.hasSession(),false);assert.equal(calls.length,2);
});
