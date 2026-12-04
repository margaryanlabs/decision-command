import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 admitSpotLimitOrder,parseStrictPositiveDecimal,DEFAULT_LIVE_RISK_CAPS,
 liveTradingHostEnabled,
} from "../src/domain/veto-charts-live-policy.ts";

const NOW=Date.UTC(2026,10,15,10,0);
const decisionId="69a4a9fd-94fa-4a92-8961-75ea3f503613";
const valid={
 venue:"binance",mode:"testnet",symbol:"BTCUSDT",side:"BUY",quantity:"0.001",
 limitPrice:"20000",clientOrderId:"veto_1234567890",decisionId,
};
const quote={bid:19999,ask:20000,observedAt:NOW-1000,symbol:"BTCUSDT"};
test("valid bounded spot testnet order is admissible",()=>{
 const r=admitSpotLimitOrder(valid,quote,NOW);
 assert.equal(r.ok,true);
 if(r.ok)assert.equal(r.notionalUsdt,20);
});
test("blocks malformed decimals and numeric coercion",()=>{
 for(const value of ["-1","1e5","0","NaN","Infinity","1.000000000"," 1","01",1]){
  assert.equal(parseStrictPositiveDecimal(value),null,String(value));
 }
});
test("fails closed on arbitrary fields, unsupported products and missing provenance",()=>{
 for(const patch of [
  {side:"SHORT"},{symbol:"BTCUSDT-PERP"},{venue:"hyperliquid"},
  {decisionId:"not-a-uuid"},{clientOrderId:"duplicate"},
  {mode:"paper"},{leverage:"20"},{withdraw:"true"},
 ]){
  const r=admitSpotLimitOrder({...valid,...patch},quote,NOW);
  assert.equal(r.ok,false,JSON.stringify(patch));
 }
});
test("prevents stale quote, bad book, notional over limit and harmful price",()=>{
 for(const [i,q] of [
  [{...valid,quantity:"0.002"},quote],
  [valid,{...quote,observedAt:NOW-5000}],
  [valid,{...quote,bid:20100}],
  [{...valid,limitPrice:"20300"},quote],
 ]){
  assert.equal(admitSpotLimitOrder(i,q,NOW).ok,false);
 }
});
test("live-money and testnet are disabled by default without separate host flags",()=>{
 const original1=process.env["VETO_CHARTS_REAL_TRADING_ENABLED"];
 const original2=process.env["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED"];
 const original3=process.env["VETO_CHARTS_EXCHANGE_TESTNET_ENABLED"];
 try{
  delete process.env["VETO_CHARTS_REAL_TRADING_ENABLED"];
  delete process.env["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED"];
  delete process.env["VETO_CHARTS_EXCHANGE_TESTNET_ENABLED"];
  assert.equal(liveTradingHostEnabled("live"),false);
  assert.equal(liveTradingHostEnabled("testnet"),false);
  process.env["VETO_CHARTS_REAL_TRADING_ENABLED"]="true";
  assert.equal(liveTradingHostEnabled("live"),false);
  process.env["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED"]="true";
  assert.equal(liveTradingHostEnabled("live"),true,
   "both explicit server flags permit mainnet host admission; each order still needs separate risk authority");
 }finally{
  for(const [name,value] of [
   ["VETO_CHARTS_REAL_TRADING_ENABLED",original1],
   ["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED",original2],
   ["VETO_CHARTS_EXCHANGE_TESTNET_ENABLED",original3],
  ]){if(value===undefined)delete process.env[name];else process.env[name]=value;}
 }
});
test("V192 requires atomic ledger reservation before provider order call",()=>{
 const bridge=readFileSync(new URL("../src/lib/veto-charts-live-execution.server.ts",import.meta.url),"utf8");
 const reserve=bridge.indexOf('db().rpc("vc_live_reserve_spot_order_v202"');
 const submit=bridge.indexOf("await submitSpotIocLimit(intent,checkedCredentials)");
 assert.ok(reserve>=0&&submit>reserve);
 assert.match(bridge,/SUBMISSION_UNKNOWN_RECONCILE_FIRST/);
 assert.match(bridge,/aes-256-gcm/);
 const api=readFileSync(new URL("../src/routes/api.charts-live.ts",import.meta.url),"utf8");
 assert.match(api,/verifyVetoChartsUser/);
 assert.match(api,/sameOrigin\(request\)/);
 assert.doesNotMatch(api,/VITE_.*TRADING_ENABLED/);
});
test("live scope is spot-only, never paper proof or derivatives",()=>{
 const venues=readFileSync(new URL("../src/lib/veto-charts-spot-venues.server.ts",import.meta.url),"utf8");
 assert.match(venues,/timeInForce:"IOC"/);
 assert.match(venues,/ordType:"ioc"/);
 assert.match(venues,/tdMode:"cash"/);
 assert.doesNotMatch(venues,/reduceOnly:true/);
 assert.deepEqual(DEFAULT_LIVE_RISK_CAPS.maxOrderUsdt,25);
});

test("V193 local exchange marks are sanitized and attributed",()=>{
 const names=["binance","bybit","okx","kraken","hyperliquid","gate","coinbase","kucoin","bitget"];
 for(const n of names){
  const svg=readFileSync(new URL("../public/assets/exchanges/"+n+".svg",import.meta.url),"utf8");
  assert.match(svg,/<svg/,"missing vector "+n);
  assert.doesNotMatch(svg,/<script|<foreignObject|onload=|href=/i,"unsafe exchange SVG "+n);
  assert.ok(svg.length<20000,"unexpectedly large SVG "+n);
 }
 const attribution=readFileSync(new URL("../public/assets/exchanges/LICENSES.md",import.meta.url),"utf8");
 assert.match(attribution,/MIT license/);
 assert.match(attribution,/trademark/i);
});
test("V193 exchange directory distinguishes 3 testnet integrations from roadmap",()=>{
 const ui=readFileSync(new URL("../src/components/charts/veto-charts-live-trading-lab.tsx",import.meta.url),"utf8");
 for(const name of ["binance","bybit","okx"])
  assert.match(ui,new RegExp('id:"'+name+'".*ready:true'),name);
 for(const name of ["hyperliquid","kraken","coinbase","kucoin","gate","bitget","mexc"])
  assert.match(ui,new RegExp('id:"'+name+'".*ready:false'),name);
 assert.match(ui,/disabled={!entry.ready}/);
 assert.match(ui,/mode:"testnet"/);
 assert.match(ui,/mainnetStatus=listState!=="ready"\?"UNVERIFIED":pilotAccount\?"PILOT":"ACCOUNT_GATE"/);
 assert.doesNotMatch(ui,/VETO_CHARTS_REAL_TRADING_ENABLED/);
});
test("V193 credential revocation erases stored ciphertext without deleting audit rows",()=>{
 const bridge=readFileSync(new URL("../src/lib/veto-charts-live-execution.server.ts",import.meta.url),"utf8");
 const sql=readFileSync(new URL("../docs/charts-release/sql-proposals/V192_REAL_SPOT_VAULT_AND_LEDGER_REVIEW_ONLY.sql",import.meta.url),"utf8");
 const revokeSql=readFileSync(new URL("../docs/charts-release/sql-proposals/V199_ATOMIC_EXCHANGE_KEY_REVOCATION.sql",import.meta.url),"utf8");
 assert.match(bridge,/vc_live_revoke_exchange_account/);
 assert.match(revokeSql,/encrypted_credentials=null/);
 assert.match(revokeSql,/vc_live_order_intents/);
 assert.match(sql,/status='REVOKED' and encrypted_credentials is null/);
 assert.match(sql,/vc_live_order_intents/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.vc_live_exchange_accounts/);
});
test("V193 API enforces Charts bearer, same origin, throttling, and separate emergency revocation",()=>{
 const api=readFileSync(new URL("../src/routes/api.charts-live.ts",import.meta.url),"utf8");
 const bridge=readFileSync(new URL("../src/lib/veto-charts-live-execution.server.ts",import.meta.url),"utf8");
 const sql=readFileSync(new URL("../docs/charts-release/sql-proposals/V192_REAL_SPOT_VAULT_AND_LEDGER_REVIEW_ONLY.sql",import.meta.url),"utf8");
 assert.ok(api.indexOf('verifyVetoChartsUser(request)')<api.indexOf('const action=body["action"]'));
 assert.match(api,/sameOrigin\(request\)/);
 assert.match(api,/limitChartsExchangeAction\(owner.id,throttleAction\)/);
 assert.match(api,/action==="revoke"/);
 assert.match(api,/action==="pause"/);
 assert.match(bridge,/data===true\?"ALLOW":data===false\?"RATE_LIMIT":"UNAVAILABLE"/);
 assert.match(sql,/vc_live_rate_limit/);
 assert.match(sql,/revoke all on function public\.vc_live_rate_limit/);
});
test("V193 account has a real exchange entry in both desktop and mobile and links Paper",()=>{
 const account=readFileSync(new URL("../src/components/charts/veto-charts-account.tsx",import.meta.url),"utf8");
 assert.match(account,/\{id:"exchange", en:"Exchanges"/);
 // Desktop Titanium groups must contain the exchange exactly once and
 // resolve every grouped entry to a real, actionable section button.
 const groupsJson=account.match(/const pccNavigationGroups = (\[.*\]) as const;/)?.[1];
 assert.ok(groupsJson);
 const groups=JSON.parse(groupsJson);
 assert.equal(groups.flatMap(group=>group.ids).filter(id=>id==="exchange").length,1);
 const desktop=account.slice(account.indexOf('<nav className="vc111-side-nav"'),account.indexOf('</aside>',account.indexOf('<nav className="vc111-side-nav"')));
 assert.match(desktop,/pccNavigationGroups\.map/);
 assert.match(desktop,/group\.ids\.map\(sectionId=>/);
 assert.match(desktop,/workspaceSections\.find\(item=>item\.id===sectionId\)/);
 assert.match(desktop,/return <button type="button" key=\{id\}/);
 assert.match(desktop,/onClick=\{\(\)=>setTab\(id\)\}/);
  assert.match(account,/shell\.sections\[id\]/);
 assert.match(account,/<details className="vi-member-select"[\s\S]*?workspaceSections\.map\([\s\S]*?<button/);
 assert.match(account,/tab==="exchange"/);
 assert.match(account,/VetoChartsLiveTradingLab key={member.user.id}/);
 assert.match(account,/onOpenPaper={\(\)=>setTab\("bots"\)}/);
 assert.match(account,/legacyExchangeOpen&&<VetoChartsExchangeReadOnly\/>/);
});
