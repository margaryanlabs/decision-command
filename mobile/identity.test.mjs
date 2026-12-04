import {test} from 'node:test';
import assert from 'node:assert/strict';
import {identityConfig,AUTH_ORIGIN,API_ORIGIN,decodeMembership,decodeAiAccess,decodeAiReason,aiAccessMessage,readIdentityAccess,createIdentityController,mobileOAuthRedirect,mobileOAuthCode,mobileOAuthCancelled,mobileOAuthStorage,mobileProviderUrl,MOBILE_AUTH_ORIGIN,MOBILE_OFFICIAL_ORIGIN,MOBILE_AUTH_STORAGE,MOBILE_PKCE_KEY} from './src/identity.mjs';
const key='sb_publishable_abcdefghijkl';
const paid={ok:true,ready:true,tier:'PRO',active:true,recurring:false,membership:{tier:'PRO',cycle:'monthly',cancelAtPeriodEnd:false,activeFrom:'2020-01-01T00:00:00Z',status:'active',activeUntil:'2099-01-01T00:00:00Z'}};
const response=(status,data)=>({status,json:async()=>data});
test('identity config pinned to consumer project and API origin',()=>{assert.ok(identityConfig('true',AUTH_ORIGIN,key,API_ORIGIN));for(const args of [['false',AUTH_ORIGIN,key,API_ORIGIN],['true','https://other.supabase.co',key,API_ORIGIN],['true',AUTH_ORIGIN,'sb_secret_example',API_ORIGIN],['true',AUTH_ORIGIN,key,'https://evil.example']])assert.equal(identityConfig(...args),null)});
test('membership unavailable is never FREE',()=>{assert.deepEqual(decodeMembership(200,{ok:true,ready:false}),{state:'unavailable'});assert.equal(decodeMembership(503,null).state,'unavailable');assert.equal(decodeMembership(200,{ok:true,ready:true,tier:'FREE',active:false,recurring:false,membership:null}).tier,'FREE')});
test('paid receipt must be consistent and current',()=>{assert.equal(decodeMembership(200,paid).tier,'PRO');assert.equal(decodeMembership(200,{...paid,membership:{...paid.membership,activeUntil:'2000-01-01'}}).state,'unavailable');assert.equal(decodeMembership(200,{...paid,membership:{...paid.membership,tier:'PLUS'}}).state,'unavailable')});
test('AI access independent of payment',()=>{assert.equal(decodeAiAccess(403,null),'restricted');assert.equal(decodeAiAccess(200,{code:'AUTHORIZED',scope:'unknown'}),'unavailable');assert.equal(decodeAiAccess(200,{code:'AUTHORIZED',scope:'dialogue'}),'authorized')});
test('read-only authenticated routes and redirects denied',async()=>{const calls=[];const data=await readIdentityAccess('token',async(url,opts)=>{calls.push([url,opts]);return url.includes('membership')?response(200,paid):response(403,null)});assert.equal(data.membership.tier,'PRO');assert.equal(data.ai,'restricted');assert.equal(calls.length,2);for(const [url,opts] of calls){assert.ok(url.startsWith(API_ORIGIN+'/api/'));assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer token')}});
test('401 invalidates combined access; network failure stays unavailable',async()=>{assert.equal((await readIdentityAccess('token',async()=>response(401,null))).ai,'signed-out');assert.equal((await readIdentityAccess('token',async()=>{throw Error()})).membership.state,'unavailable')});
test('OTP does not create account; verified session and local logout',async()=>{let options;const c=createIdentityController({signInWithOtp:async o=>{options=o;return {}},verifyOtp:async()=>({data:{session:{access_token:'token',user:{id:'u'},expires_at:4102444800}}}),getUser:async()=>({data:{user:{id:'u'}}}),signOut:async()=>({})},async()=>response(403,null));assert.equal(await c.requestCode('a@example.com'),true);assert.equal(options.options.shouldCreateUser,false);assert.equal((await c.verify('a@example.com','123456')).state,'verified');assert.equal(c.hasSession(),true);assert.equal((await c.signOut()).revoked,true);assert.equal(c.hasSession(),false)});
test('mismatched account rejected before gateway',async()=>{const c=createIdentityController({verifyOtp:async()=>({data:{session:{access_token:'token',user:{id:'u'}}}}),getUser:async()=>({data:{user:{id:'other'}}})},async()=>{assert.fail('gateway called')});assert.equal((await c.verify('a@example.com','123456')).state,'unavailable')});
test('logout invalidates in-flight verification',async()=>{let resolve;const c=createIdentityController({verifyOtp:()=>new Promise(r=>{resolve=r}),signOut:async()=>({})});const p=c.verify('a@example.com','123456');await c.signOut();resolve({data:{session:{access_token:'token',user:{id:'u'}}}});assert.equal((await p).state,'superseded');assert.equal(c.hasSession(),false)});

test('expired OTP session never reaches owner or gateway check',async()=>{const c=createIdentityController({verifyOtp:async()=>({data:{session:{access_token:'token',user:{id:'u'},expires_at:1}}}),getUser:async()=>assert.fail('expired session used')},async()=>assert.fail('expired session used'));assert.equal((await c.verify('a@example.com','123456')).state,'unavailable');assert.equal(c.hasSession(),false)});
test('expiry clears a previously verified session and blocks AI',async()=>{const c=createIdentityController({verifyOtp:async()=>({data:{session:{access_token:'token',user:{id:'u'},expires_at:4102444800}}}),getUser:async()=>({data:{user:{id:'u'}}})},async(url)=>url.includes('membership')?response(200,paid):response(200,{code:'AUTHORIZED',scope:'dialogue'}));assert.equal((await c.verify('a@example.com','123456')).state,'verified');assert.equal(c.hasSession(4102444800000),false);assert.equal((await c.aiRequest('dialogue_list',{})).state,'signed-out')});

function cancellableIdentity(fetcher){return createIdentityController({verifyOtp:async()=>({data:{session:{access_token:'token',user:{id:'u'},expires_at:4102444800}}}),getUser:async()=>({data:{user:{id:'u'}}}),signOut:async()=>({})},async(url,opts)=>opts.method==='POST'?fetcher(url,opts):url.includes('membership')?response(200,paid):response(200,{code:'AUTHORIZED',scope:'dialogue'}))}
test('client stop aborts actual fetch and preserves verified session; no automatic retry',async()=>{let calls=0;const c=cancellableIdentity(async(url,opts)=>{calls++;return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}))});await c.verify('a@example.com','123456');const stop=new AbortController();const pending=c.aiRequest('contextual_ask',{symbol:'BTCUSDT',locale:'en',question:'BTC brief',external_planner:false},stop.signal);stop.abort();assert.equal((await pending).state,'cancelled');assert.equal(c.hasSession(),true);assert.equal(calls,1)});
test('late successful response after stop is discarded; logout remains superseded',async()=>{let resolve;const c=cancellableIdentity(()=>new Promise(r=>{resolve=r}));await c.verify('a@example.com','123456');const stop=new AbortController();const p=c.aiRequest('dialogue_list',{},stop.signal);stop.abort();resolve(response(200,{secret:'late'}));assert.deepEqual(await p,{state:'cancelled'});const q=c.aiRequest('dialogue_list',{});await c.signOut();resolve(response(200,{secret:'old account'}));assert.deepEqual(await q,{state:'superseded'})});
test('pre-aborted request never reaches transport and releases lock',async()=>{let calls=0;const c=cancellableIdentity(async()=>{calls++;return response(200,{ok:true})});await c.verify('a@example.com','123456');const stop=new AbortController();stop.abort();assert.equal((await c.aiRequest('dialogue_list',{},stop.signal)).state,'cancelled');assert.equal(calls,0);assert.equal((await c.aiRequest('dialogue_list',{})).state,'received');assert.equal(calls,1)});

function memoryIdentity(fetcher){return createIdentityController({verifyOtp:async()=>({data:{session:{access_token:'token',user:{id:'u'},expires_at:4102444800}}}),getUser:async()=>({data:{user:{id:'u'}}}),signOut:async()=>({})},async(url,opts)=>url.endsWith('/api/charts-memory')?fetcher(url,opts):url.includes('membership')?response(200,paid):response(200,{code:'AUTHORIZED',scope:'dialogue'}))}
test('memory cancel releases request lock without signing out',async()=>{let calls=0;const c=memoryIdentity(async(url,opts)=>{calls++;if(calls===1)return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}));return response(200,{ok:true})});await c.verify('a@example.com','123456');const stop=new AbortController();const pending=c.memoryRequest(stop.signal);stop.abort();assert.deepEqual(await pending,{state:'cancelled'});assert.equal(c.hasSession(),true);assert.equal((await c.memoryRequest()).state,'received');assert.equal(calls,2)});
test('late memory after logout cannot enter next session',async()=>{let resolve;const c=memoryIdentity(()=>new Promise(r=>{resolve=r}));await c.verify('a@example.com','123456');const pending=c.memoryRequest();await c.signOut();resolve(response(200,{ok:true,receipts:['old account']}));assert.deepEqual(await pending,{state:'superseded'});assert.equal(c.hasSession(),false)});

test('verified account can recheck AI access without repeating OTP or granting client authority',async()=>{
 let allowed=false,calls=0;const c=createIdentityController({verifyOtp:async()=>({data:{session:{access_token:'token',user:{id:'u'},expires_at:4102444800}}}),getUser:async()=>({data:{user:{id:'u'}}})},async(url,opts)=>{if(opts.method==='POST'){calls++;return response(200,{ok:true})}return url.includes('membership')?response(200,paid):allowed?response(200,{code:'AUTHORIZED',scope:'dialogue'}):response(403,null)});
 assert.equal((await c.verify('a@example.com','123456')).ai,'restricted');assert.equal((await c.aiRequest('dialogue_list',{})).state,'restricted');allowed=true;assert.equal((await c.refreshAccess()).ai,'authorized');assert.equal((await c.aiRequest('dialogue_list',{})).state,'received');assert.equal(calls,1);allowed=false;assert.equal((await c.refreshAccess()).ai,'restricted');assert.equal((await c.aiRequest('dialogue_list',{})).state,'restricted');assert.equal(calls,1);
});

test('explicit registration is gated and never implicit in existing-account login',async()=>{const flags=[];const auth={signInWithOtp:async x=>{flags.push(x.options.shouldCreateUser);return {}}};const closed=createIdentityController(auth,async()=>{throw Error()});assert.equal(await closed.requestCode('a@example.com','register'),false);const enabled=createIdentityController(auth,async()=>{throw Error()},null,false,true);assert.equal(await enabled.requestCode('a@example.com','login'),true);assert.equal(await enabled.requestCode('a@example.com','register'),true);assert.deepEqual(flags,[false,true])});

test('Google callback accepts only exact configured origin and one code',()=>{assert.equal(mobileOAuthRedirect(true,MOBILE_AUTH_ORIGIN),MOBILE_AUTH_ORIGIN+'/');assert.equal(mobileOAuthRedirect(false,MOBILE_AUTH_ORIGIN),null);assert.equal(mobileOAuthCode(MOBILE_AUTH_ORIGIN+'/?code=abc',true),'abc');for(const path of ['/?code=a&code=b','/?code=a&next=evil','/#access_token=a','/other?code=a'])assert.equal(mobileOAuthCode(MOBILE_AUTH_ORIGIN+path,true),null);assert.equal(mobileOAuthCode('https://evil.example/?code=abc',true),null);assert.equal(mobileProviderUrl(AUTH_ORIGIN+'/auth/v1/authorize?provider=google',AUTH_ORIGIN),AUTH_ORIGIN+'/auth/v1/authorize?provider=google');assert.equal(mobileProviderUrl(AUTH_ORIGIN+'/auth/v1/authorize?provider=github',AUTH_ORIGIN),null);assert.equal(mobileProviderUrl('https://evil.example/auth/v1/authorize?provider=google',AUTH_ORIGIN),null)});
test('PKCE storage retains verifier only, never user or session tokens',()=>{const disk=new Map();const storage=mobileOAuthStorage({getItem:k=>disk.get(k),setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)});storage.setItem(MOBILE_AUTH_STORAGE,'session');storage.setItem(MOBILE_AUTH_STORAGE+'-user','user');storage.setItem(MOBILE_PKCE_KEY,'verifier');assert.equal(disk.has(MOBILE_AUTH_STORAGE),false);assert.equal(disk.size,1);assert.equal(storage.getItem(MOBILE_AUTH_STORAGE),'session');storage.removeItem(MOBILE_PKCE_KEY);assert.equal(disk.size,0)});
test('Google exchange uses same verified owner and server admission as OTP',async()=>{const auth={exchangeCodeForSession:async()=>({data:{session:{access_token:'token',user:{id:'u'},expires_at:4102444800}}}),getUser:async()=>({data:{user:{id:'u'}}})};const c=createIdentityController(auth,async()=>response(403,null));const result=await c.exchangeOAuth('code');assert.equal(result.state,'verified');assert.equal(result.ai,'restricted');assert.equal(c.hasSession(),true);const bad=createIdentityController({...auth,getUser:async()=>({data:{user:{id:'other'}}})},async()=>assert.fail('gateway called'));assert.equal((await bad.exchangeOAuth('code')).state,'unavailable')});

test('denial diagnostic is not authorization even with Charts PRO',()=>{for(const [status,body,reason] of [[403,{code:'OPERATOR_REQUIRED'},'consumer-access-not-granted'],[403,{code:'MOBILE_ORIGIN_RESTRICTED'},'origin-restricted'],[403,{code:'AUTHORIZED',scope:'dialogue'},'access-denied'],[0,null,'connection-unverified'],[404,null,'gateway-unavailable']]){assert.equal(decodeAiReason(status,body),reason);assert.notEqual(decodeAiAccess(status,body),'authorized');assert.ok(aiAccessMessage(reason,true))}assert.equal(decodeAiReason(200,{code:'AUTHORIZED',scope:'dialogue'}),null);assert.equal(aiAccessMessage('malicious text'),null)});
test('official origin is exact and explicitly gated, existing preview unaffected',()=>{assert.equal(mobileOAuthRedirect(true,MOBILE_OFFICIAL_ORIGIN),null);assert.equal(mobileOAuthRedirect(true,MOBILE_OFFICIAL_ORIGIN,true),MOBILE_OFFICIAL_ORIGIN+'/');assert.equal(mobileOAuthRedirect(false,MOBILE_OFFICIAL_ORIGIN,true),null);assert.equal(mobileOAuthRedirect(true,MOBILE_OFFICIAL_ORIGIN+'.invalid',true),null);assert.equal(mobileOAuthRedirect(true,MOBILE_AUTH_ORIGIN),MOBILE_AUTH_ORIGIN+'/')});

test('OAuth callbacks stay exact, cancellation never becomes a session',()=>{assert.equal(mobileOAuthCode(MOBILE_OFFICIAL_ORIGIN+'/?code=abc',true),null);assert.equal(mobileOAuthCode(MOBILE_OFFICIAL_ORIGIN+'/?code=abc',true,true),'abc');for(const suffix of ['/?error=access_denied&error_description=private','/#error=access_denied']){assert.equal(mobileOAuthCancelled(MOBILE_AUTH_ORIGIN+suffix,true),true);assert.equal(mobileOAuthCode(MOBILE_AUTH_ORIGIN+suffix,true),null)}assert.equal(mobileOAuthCancelled(MOBILE_OFFICIAL_ORIGIN+'/?error=access_denied',true),false);assert.equal(mobileOAuthCancelled(MOBILE_AUTH_ORIGIN+'/?code=abc&error=access_denied',true),false);assert.equal(mobileOAuthCancelled(MOBILE_AUTH_ORIGIN+'/#error=access_denied&access_token=secret',true),false)});
test('verified PRO receipt retains diagnostic and never upgrades AI',async()=>{const x=await readIdentityAccess('token',async url=>url.includes('membership')?response(200,paid):response(403,{code:'OPERATOR_REQUIRED',message:'private'}));assert.equal(x.membership.tier,'PRO');assert.equal(x.ai,'restricted');assert.equal(x.aiReason,'consumer-access-not-granted')});

test('renewal revalidates the same owner and fresh server rights; new tokens remain in memory',async()=>{let allow=true,refreshCalls=0;const original={access_token:'old',refresh_token:'refresh',user:{id:'u'},expires_at:4102444800};const auth={verifyOtp:async()=>({data:{session:original}}),getUser:async()=>({data:{user:{id:'u'}}}),refreshSession:async opts=>{assert.equal(opts.refresh_token,'refresh');refreshCalls++;return {data:{session:{...original,access_token:'new',refresh_token:'next'}}}}};const c=createIdentityController(auth,async url=>url.includes('membership')?response(200,paid):allow?response(200,{code:'AUTHORIZED',scope:'dialogue'}):response(403,null));assert.equal((await c.verify('a@example.com','123456')).ai,'authorized');allow=false;const renewed=await c.renewSession();assert.equal(renewed.state,'verified');assert.equal(renewed.ai,'restricted');assert.equal(c.hasSession(),true);assert.equal(refreshCalls,1)});
test('renewal rejects a changed owner before checking server rights',async()=>{const original={access_token:'old',refresh_token:'refresh',user:{id:'u'},expires_at:4102444800};let reads=0;const c=createIdentityController({verifyOtp:async()=>({data:{session:original}}),getUser:async()=>({data:{user:{id:'u'}}}),refreshSession:async()=>({data:{session:{...original,user:{id:'other'}}}})},async()=>{reads++;return response(403,null)});await c.verify('a@example.com','123456');assert.equal((await c.renewSession()).state,'signed-out');assert.equal(c.hasSession(),false);assert.equal(reads,2)});
test('renewal response after logout is discarded',async()=>{const original={access_token:'old',refresh_token:'refresh',user:{id:'u'},expires_at:4102444800};let resolve;const c=createIdentityController({verifyOtp:async()=>({data:{session:original}}),getUser:async()=>({data:{user:{id:'u'}}}),refreshSession:()=>new Promise(r=>{resolve=r}),signOut:async()=>({})},async()=>response(403,null));await c.verify('a@example.com','123456');const pending=c.renewSession();await c.signOut();resolve({data:{session:original}});assert.equal((await pending).state,'superseded');assert.equal(c.hasSession(),false)});

test('automatic renewal is limited to an admitted live session near expiry',async()=>{
 const expires_at=Math.floor(Date.now()/1000)+60;
 const candidate={access_token:'old',refresh_token:'refresh',user:{id:'u'},expires_at};
 const auth={verifyOtp:async()=>({data:{session:candidate}}),getUser:async()=>({data:{user:{id:'u'}}}),refreshSession:async()=>({data:{session:{...candidate,access_token:'new',refresh_token:'next'}}})};
 const c=createIdentityController(auth,async()=>response(403,null));
 assert.equal(c.renewalDue(),false);await c.verify('a@example.com','123456');
 assert.equal(c.renewalDue(),true);assert.equal(c.renewalDue(expires_at*1000-90001),false);assert.equal(c.renewalDue(expires_at*1000),true);assert.equal(c.renewalDue(expires_at*1000+300000),false);
 assert.equal((await c.renewSession()).state,'verified');assert.equal(c.renewalDue(),false);
 await c.signOut();assert.equal(c.renewalDue(),false);
});
test('automatic renewal does not interrupt admitted active AI work',async()=>{
 let resolve,refreshes=0;const candidate={access_token:'old',refresh_token:'refresh',user:{id:'u'},expires_at:Math.floor(Date.now()/1000)+60};
 const c=createIdentityController({verifyOtp:async()=>({data:{session:candidate}}),getUser:async()=>({data:{user:{id:'u'}}}),refreshSession:async()=>{refreshes++;return {data:{session:candidate}}}},async(url,opts)=>opts.method==='POST'?new Promise(r=>{resolve=r}):url.includes('membership')?response(200,paid):response(200,{code:'AUTHORIZED',scope:'dialogue'}));
 await c.verify('a@example.com','123456');const p=c.aiRequest('dialogue_list',{});assert.equal(c.renewalDue(),false);assert.equal((await c.renewSession()).state,'busy');assert.equal(refreshes,0);
 resolve(response(200,{ok:true}));assert.equal((await p).state,'received');assert.equal(c.renewalDue(),true);
});
test('missing refresh token cannot activate automatic renewal',async()=>{
 const c=createIdentityController({verifyOtp:async()=>({data:{session:{access_token:'old',user:{id:'u'},expires_at:Math.floor(Date.now()/1000)+60}}}),getUser:async()=>({data:{user:{id:'u'}}}),refreshSession:async()=>assert.fail('no refresh token')},async()=>response(403,null));
 await c.verify('a@example.com','123456');assert.equal(c.renewalDue(),false);
});

test('foreground recovery admits only freshly verified same-owner session after short expiry',async()=>{
 const original={access_token:'old',refresh_token:'refresh',user:{id:'u'},expires_at:Math.floor(Date.now()/1000)+60};
 const calls=[];
 const c=createIdentityController({verifyOtp:async()=>({data:{session:original}}),getUser:async token=>{calls.push(token);return {data:{user:{id:'u'}}}},refreshSession:async()=>({data:{session:{...original,access_token:'fresh',expires_at:Math.floor(Date.now()/1000)+3600}}})},async()=>response(403,null));
 await c.verify('a@example.com','123456');
 original.expires_at=Math.floor(Date.now()/1000)-1;
 assert.equal(c.hasSession(),false);assert.equal(c.renewalDue(),true);assert.equal((await c.aiRequest('dialogue_list',{})).state,'signed-out');
 assert.equal((await c.renewSession()).state,'verified');assert.equal(c.hasSession(),true);assert.ok(calls.includes('fresh'));
});
test('expired recovery window is bounded',async()=>{
 const original={access_token:'old',refresh_token:'refresh',user:{id:'u'},expires_at:Math.floor(Date.now()/1000)+60};
 const c=createIdentityController({verifyOtp:async()=>({data:{session:original}}),getUser:async()=>({data:{user:{id:'u'}}}),refreshSession:async()=>assert.fail('expired recovery')},async()=>response(403,null));
 await c.verify('a@example.com','123456');original.expires_at=Math.floor(Date.now()/1000)-301;
 assert.equal(c.renewalDue(),false);assert.equal(c.hasSession(),false);assert.equal((await c.renewSession()).state,'signed-out');
});
test('in-flight renewal reports busy instead of signing out private requests',async()=>{
 let resolve;const original={access_token:'old',refresh_token:'refresh',user:{id:'u'},expires_at:Math.floor(Date.now()/1000)+60};
 const c=createIdentityController({verifyOtp:async()=>({data:{session:original}}),getUser:async()=>({data:{user:{id:'u'}}}),refreshSession:()=>new Promise(r=>{resolve=r}),signOut:async()=>({})},async()=>response(403,null));
 await c.verify('a@example.com','123456');const p=c.renewSession();assert.equal(c.isRenewing(),true);
 assert.equal((await c.aiRequest('dialogue_list',{})).state,'busy');assert.equal((await c.memoryRequest()).state,'busy');assert.equal((await c.activityRequest()).state,'busy');
 await c.signOut();resolve({data:{session:original}});assert.equal((await p).state,'superseded');assert.equal(c.isRenewing(),false);assert.equal(c.hasSession(),false);
});

test('Mobile rejects an unexpected operator scope even on verified PRO',async()=>{
 assert.equal(decodeAiAccess(200,{code:'AUTHORIZED',scope:'operator'}),'unavailable');
 assert.equal(decodeAiReason(200,{code:'AUTHORIZED',scope:'operator'}),'unexpected-scope');
 assert.ok(aiAccessMessage('unexpected-scope',true));
 const c=createIdentityController({verifyOtp:async()=>({data:{session:{access_token:'token',user:{id:'u'},expires_at:4102444800}}}),getUser:async()=>({data:{user:{id:'u'}}})},async(url,opts)=>{if(opts.method==='POST')assert.fail('operator receipt must not permit POST');return url.includes('membership')?response(200,paid):response(200,{code:'AUTHORIZED',scope:'operator'})});
 const result=await c.verify('a@example.com','123456');assert.equal(result.state,'verified');assert.equal(result.ai,'unavailable');assert.equal((await c.aiRequest('dialogue_list',{})).state,'restricted');
});

test('access refresh during token renewal is busy, not signed-out',async()=>{
 const candidate={access_token:'old',refresh_token:'refresh',user:{id:'u'},expires_at:Math.floor(Date.now()/1000)+60};
 let resolve;
 const c=createIdentityController({verifyOtp:async()=>({data:{session:candidate}}),getUser:async()=>({data:{user:{id:'u'}}}),refreshSession:()=>new Promise(r=>{resolve=r})},async()=>response(403,null));
 await c.verify('a@example.com','123456');const pending=c.renewSession();
 assert.equal((await c.refreshAccess()).state,'busy');assert.equal(c.isRenewing(),true);
 resolve({data:{session:{...candidate,access_token:'new'}}});assert.equal((await pending).state,'verified');assert.equal(c.hasSession(),true);
});
test('renewal cooldown is not inherited by a new verified account or OAuth session',async()=>{
 let owner='a';const session=()=>({access_token:'token-'+owner,refresh_token:'refresh-'+owner,user:{id:owner},expires_at:Math.floor(Date.now()/1000)+60});
 const auth={verifyOtp:async()=>({data:{session:session()}}),exchangeCodeForSession:async()=>({data:{session:session()}}),getUser:async()=>({data:{user:{id:owner}}}),refreshSession:async()=>({data:{session:session()}}),signOut:async()=>({})};
 const c=createIdentityController(auth,async()=>response(403,null));await c.verify('a@example.com','123456');await c.renewSession();assert.equal(c.renewalDue(),false);
 owner='b';assert.equal((await c.verify('b@example.com','123456')).state,'verified');assert.equal(c.renewalDue(),true);
 await c.renewSession();assert.equal(c.renewalDue(),false);
 owner='c';assert.equal((await c.exchangeOAuth('code')).state,'verified');assert.equal(c.renewalDue(),true);
});
test('invalid session credential or owner never reaches server entitlement reads',async()=>{
 let reads=0,ownerChecks=0;
 for(const [access_token,user] of [[{}, {id:'u'}],[' ',{id:'u'}],['token',{id:7}],['token',{id:''}]]){
  const c=createIdentityController({verifyOtp:async()=>({data:{session:{access_token,user,expires_at:4102444800}}}),getUser:async()=>{ownerChecks++;return {data:{user}}}},async()=>{reads++;return response(200,paid)});
  assert.notEqual((await c.verify('a@example.com','123456')).state,'verified');assert.equal(c.hasSession(),false);
 }
 assert.equal(reads,0);assert.equal(ownerChecks,0);
});
test('expiry during owner verification cannot forward expired credentials to access gateway',async()=>{
 const candidate={access_token:'token',user:{id:'u'},expires_at:Math.floor(Date.now()/1000)+60};let reads=0;
 const c=createIdentityController({verifyOtp:async()=>({data:{session:candidate}}),getUser:async()=>{candidate.expires_at=1;return {data:{user:{id:'u'}}}}},async()=>{reads++;return response(200,paid)});
 assert.equal((await c.verify('a@example.com','123456')).state,'unavailable');assert.equal(c.hasSession(),false);assert.equal(reads,0);
});
