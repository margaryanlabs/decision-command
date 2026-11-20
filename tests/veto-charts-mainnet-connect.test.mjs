import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { probeMainnetReadOnlyAccount, verifySpotCredentials } from "../src/lib/veto-charts-spot-venues.server.ts";

import * as perpetualRisk from "../src/domain/veto-charts-perpetual-risk.ts";

const owner = "11111111-1111-4111-8111-111111111111";
const accountId = "22222222-2222-4222-8222-222222222222";
const credential = { apiKey: "FixtureKey012345", apiSecret: "FixtureSecret543210" };
const uid = "98765";
const perms = {
  ipRestrict: true, enableReading: true, enableWithdrawals: false, enableInternalTransfer: false,
  permitsUniversalTransfer: false, enableMargin: false, enableFutures: false, enableVanillaOptions: false,
  enableFixApiTrade: false, enableSpotAndMarginTrading: false, enablePortfolioMarginTrading: false,
};

function load(path, imports, env = {}) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  const importer = (id) => {
    if (!Object.hasOwn(imports, id)) throw new Error("Unexpected import " + id);
    return imports[id];
  };
  new Function("exports", "require", "process", js)(exports, importer, { env });
  return exports;
}

const fixtures = {
 binance: { origin: "https://api.binance.com", paths: ["/sapi/v1/account/apiRestrictions", "/api/v3/account"],
  reads: [perms, { uid: Number(uid), accountType: "SPOT", balances: [] }] },
 bybit: { origin: "https://api.bybit.com", paths: ["/v5/user/query-api", "/v5/account/wallet-balance"],
  reads: [{ retCode: 0, result: { readOnly: 1, userID: uid, permissions: { Wallet: [] }, ips: ["192.0.2.1"] } },
    { retCode: 0, result: { list: [{ accountType: "UNIFIED", coin: [] }] } }] },
 okx: { origin: "https://openapi.okx.com", paths: ["/api/v5/account/config", "/api/v5/account/balance"],
  reads: [{ code: "0", data: [{ uid, acctLv: "2", perm: "read_only", ip: "192.0.2.1" }] },
    { code: "0", data: [{ details: [] }] }] },
};

function setup({ venue = "binance", databaseRow, permissionFixture, rate = true, vault = true, race = false, status = 200, pilot, claimResult = "CLAIMED", outboundState = "ACCEPTED_NOT_FILLED",
 testnetFlag = false, testnetOwners = "", automation = false, recovery = false,
 recoveryOutcome = null, workerEnv = {}, perpetualMarket, perpetualDataEnabled = true,
 managed = false } = {}) {
  const scenario = fixtures[venue];
  const keys = venue === "okx" ? { ...credential, passphrase: "FixturePassphrase" } : credential;
  const calls = [];
  const tradeCredentials=automation?{...credential,expectedAccountUid:uid}:credential;
  let firstSignal=true;
  const workerToken="worker_token_fixture_"+"w".repeat(55);
  const vaultKey = crypto.randomBytes(32);
  let row = databaseRow;
  if (pilot) {
    const nonce = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", vaultKey, nonce);
    cipher.setAAD(Buffer.from("VETO_CHARTS_SPOT_V1:" + owner + ":binance:live"));
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(tradeCredentials)), cipher.final()]);
    row = { id: accountId, owner_id: owner, mode: "live", venue: "binance", status: "LIVE_APPROVED",
      credential_fingerprint: "fixture-fingerprint",
      encrypted_credentials: Buffer.concat([Buffer.from([1]), nonce, cipher.getAuthTag(), encrypted]).toString("base64") };
  }
  const db = {
    rpc(name, params) {
      calls.push(["rpc", name, params]);
      if(name==="vc_live_authorize_binance_spot_automation"){
        const allowed=firstSignal;
        firstSignal=false;
        return {data:allowed?{ownerId:owner,approvalId:pilotRequest.approvalId,product:"veto"}:null,error:null};
      }
      const pilotResult = {
        vc_helix_spot_recover_decision: recoveryOutcome,
        vc_live_enroll_binance_spot_automation:{code:"CONSENT_RECORDED",accountId,mandateId:owner},
        vc_live_stop_binance_spot_automation:true,
        vc_live_read_binance_spot_pilot: pilot,
        vc_live_prepare_spot_pilot_order: "RESERVED_FOR_PILOT",
        vc_live_claim_binance_spot_pilot: claimResult,
        vc_live_claim_managed_spot: claimResult,
        vc_live_control_bot:{code:"BOT_SAVED",run:{id:accountId,state:"DRAFT",revision:1}},
        vc_live_apply_order_observation: "UPDATED",
      };
      return { data: Object.hasOwn(pilotResult, name) ? pilotResult[name] : rate, error: null };
    },
    from(table) {
      assert.equal(table, "vc_live_exchange_accounts");
      const filters = {};
      let resultColumns, write, operation;
      const chain = {
        select(columns) { resultColumns = columns; return chain; },
        eq(key, value) { filters[key] = value; return chain; },
        insert(value) { write = value; operation = "insert"; return chain; },
        update(value) { write = value; operation = "update"; return chain; },
        maybeSingle() {
          if (!write) {
            assert.deepEqual(filters, pilot ? { owner_id: owner, id: accountId } : { owner_id: owner, venue, mode: "live" });
            return { data: row, error: null };
          }
          calls.push([operation, write, filters]);
          assert.equal(resultColumns, "id,venue,mode,status");
          if (race) return { data: null, error: null };
          row = { id: accountId, ...write };
          return { data: { id: accountId, venue: row.venue, mode: row.mode, status: row.status }, error: null };
        },
      };
      return chain;
    },
  };
  const apiSecret = "serviceRoleFixtureValue123456";
  const worker = load("src/lib/veto-charts-live-execution.server.ts", {
    "@tanstack/react-start/server-only": {},
    "node:crypto": crypto,
    "./veto-charts-billing.server": { chartsServiceClient: () => db, chartsServiceReady: () => true },
    "./veto-charts-auth.server": { vetoChartsOwnerStorageConfig: () => ({ secret: apiSecret }) },
    "../domain/veto-charts-live-policy": {
      liveSpotAutomationHostEnabled: () => automation,
      managedLiveTradingHostEnabled: () => managed,
      liveTradingHostEnabled: (mode) => mode === "live" ? !!pilot : testnetFlag,
      admitSpotLimitOrder: (intent) => ({ ok: true, intent, notionalUsdt: 10 }),
    },
    "./veto-charts-spot-venues.server": {
      fetchSpotQuote: async () => ({ bid: 9999, ask: 10001, observedAt: Date.now() }),
      fetchSpotVenueRules: async () => ({ observedAt: Date.now() }),
      fetchSpotAvailableFunds: async () => ({ observedAt: Date.now() }),
      verifySpotCredentials: async (_, mode, keys) => {
        assert.equal(mode, "live"); assert.deepEqual(keys, tradeCredentials); return true;
      },
      submitClaimedBinanceSpotPilot: async (intent) => {
        calls.push(["POST", intent]);
        return { state: outboundState, exchangeOrderId: outboundState === "UNKNOWN" ? null : "venue-order-1" };
      },
      probeMainnetReadOnlyAccount: (target, submittedKeys, id) => probeMainnetReadOnlyAccount(target, submittedKeys, id, async (address, init) => {
        const request = new URL(address);
        assert.equal(target, venue);
        assert.equal(request.origin, scenario.origin);
        assert.equal(init.method, "GET");
        calls.push(["GET", request.pathname]);
        if (status !== 200) return Response.json({}, { status });
        const index = scenario.paths.indexOf(request.pathname);
        assert.ok(index >= 0);
        if (venue === "okx") {
          assert.equal(init.headers["x-simulated-trading"], undefined);
          assert.equal(init.headers["OK-ACCESS-PASSPHRASE"], keys.passphrase);
        }
        return Response.json(index === 0 && permissionFixture ? permissionFixture : scenario.reads[index]);
      }),
    },
    "../domain/veto-charts-perpetual-risk.ts":perpetualRisk,
    "./veto-charts-perpetual-markets.server.ts":{
      async fetchPerpetualMarket(venue,base){
        calls.push(["perpetual-market",venue,base]);
        if(!perpetualMarket)throw Error("Fixture venue unavailable");
        return {...perpetualMarket,observedAt:Date.now(),fundingObservedAt:Date.now()};
      },
      async fetchPerpetualTakerFee(market,account){
        calls.push(["perpetual-fee",market.venue,account.venue]);
        return "5.5";
      },
      async fetchPerpetualAccountSettings(){
        return {positionMode:"ONE_WAY",marginMode:"ISOLATED",leverage:"2",autoAddMargin:false};
      },
    },
    "../domain/veto-charts-spot-venue-rules": { assessSpotVenueRules:()=>({ok:true}) },
    "../domain/veto-charts-spot-funds": { assessSpotAvailableFunds:()=>({ok:true}) },
    "../domain/veto-charts-spot-order-state": {}, "../domain/veto-charts-spot-order-suggestion": {},
    "../domain/veto-charts-ledger-observation": {}, "../domain/veto-charts-pending-ledger": {},
  }, { VETO_CHARTS_SUPABASE_SECRET_KEY: apiSecret,VETO_CHARTS_TESTNET_OPERATOR_IDS:testnetOwners,
    VETO_CHART_DERIVATIVES_MULTIVENUE_ENABLED:perpetualDataEnabled?"true":"false",
    ...(vault ? { VETO_CHARTS_EXCHANGE_VAULT_KEY_B64: vaultKey.toString("base64") } : {}) });
  const { Route } = load("src/routes/api.charts-live.ts", {
    "@tanstack/react-router": { createFileRoute: () => (route) => route },
    "@/lib/veto-charts-auth.server": { verifyVetoChartsUser: async (request) =>
      request.headers.get("authorization") === "Bearer fixture" ? { id: owner } : null },
    "@/lib/veto-charts-live-execution.server": worker,
  });
  const post = (body = {}, { token = true, origin = "https://example.com" } = {}) =>
    Route.server.handlers.POST({ request: new Request("https://example.com/api/charts-live", {
      method: "POST", headers: { "Content-Type": "application/json", origin, ...(token ? { Authorization: "Bearer fixture" } : {}) },
      body: JSON.stringify(body.action?.includes("mainnet-pilot") ? body :
        { action: "connect-mainnet-readonly", venue, accountUid: uid, ...keys, ...body }),
    }) });
  const automationRoute=load("src/routes/api.charts-spot-automation.ts",{
    "@tanstack/react-router":{createFileRoute:()=>route=>route},
    "node:crypto":crypto,
    "@/lib/veto-charts-live-execution.server":worker,
  },{...workerEnv,VETO_CHARTS_SPOT_AUTOMATION_WORKER_TOKEN:workerToken,
     VETO_HELIX_SPOT_RECONCILIATION_ENABLED:recovery?"true":"false"});
  const notifyWorker=(signal,{token=workerToken,origin,reconcile=false,requestOrigin="https://example.com",forwardedProto}={})=>
    automationRoute.Route.server.handlers.POST({request:new Request(requestOrigin+"/api/charts-spot-automation"+(reconcile?"?reconcile=1":""),{
      method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token,...(origin?{origin}:{}),
        ...(forwardedProto?{"x-forwarded-proto":forwardedProto}:{})},
      body:JSON.stringify(signal),
    })});
  return { post, notifyWorker, calls, vaultKey, keys, operatorAccess:worker.chartsTestnetOperatorAccess };
}

test("managed config binds identity to verified login and Start requires runtime release",async()=>{
 const draft={action:"bot-configure",accountId,market:"futures",revision:0,
  ownerId:"99999999-9999-4999-8999-999999999999",base:"BTC",strategy:"VELOCITY",
  capital:"100",maxNotional:"100",maxRisk:"2",maxDailyLoss:"5",maxDrawdown:"10",
  leverage:2,stopBps:100,takeProfitBps:200,helixAccess:true};
 const {post,calls}=setup();
 assert.equal((await post(draft,{token:false})).status,401);
 assert.equal((await post(draft,{origin:"https://attacker.example"})).status,403);
 assert.equal((await post(draft)).status,200);
 const config=calls.find(call=>call[1]==="vc_live_control_bot")[2];
 assert.equal(config.p_owner,owner);
 assert.equal(config.p_terms.helixAccess,false);
 assert.ok(!Object.hasOwn(config.p_terms,"ownerId"));
 assert.equal((await post({action:"bot-start",accountId,market:"futures",revision:1,consent:true,releaseId:owner})).status,409);
 assert.equal((await post({action:"bot-emergency",accountId,market:"futures"})).status,200);
 assert.equal(calls.at(-1)[2].p_operation,"emergency");
 assert.equal(calls.filter(call=>call[0]==="POST").length,0);
});

test("only the recovery worker can close a durably proven unsent HELIX decision",async()=>{
  const {notifyWorker,calls}=setup({recovery:true,recoveryOutcome:{outcome:"NEVER_RESERVED"}});
  const observedAt=Date.now()-120_000;
  const body={accountId,decisionId:owner,observedAt};
  assert.equal((await notifyWorker(body,{reconcile:true,token:"x".repeat(50)})).status,404);
  assert.equal((await notifyWorker(body,{reconcile:true,origin:"https://example.com"})).status,404);
  assert.equal((await notifyWorker(body)).status,404);
  assert.equal((await notifyWorker({...body,side:"BUY"},{reconcile:true})).status,400);
  assert.equal((await notifyWorker({...body,observedAt:Date.now()+60_000},{reconcile:true})).status,409);
  assert.deepEqual(calls,[]);
  const response=await notifyWorker(body,{reconcile:true});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true,terminal:true,state:"REJECTED",source:"NEVER_RESERVED_LOCALLY"});
  assert.deepEqual(calls,[["rpc","vc_helix_spot_recover_decision",{
    p_account_id:accountId,p_decision_id:owner,p_observed_at:new Date(observedAt).toISOString(),
  }]]);
  const unresolved=setup({recovery:true});
  const missing=await unresolved.notifyWorker(body,{reconcile:true});
  assert.equal(missing.status,409);
  assert.equal((await missing.json()).code,"HELIX_RECONCILIATION_TARGET_UNAVAILABLE");
});

test("worker ingress accepts Render edge TLS on the pinned Charts service",async()=>{
  const config={recovery:true,recoveryOutcome:{outcome:"NEVER_RESERVED"}};
  const render=setup({...config,workerEnv:{NODE_ENV:"production",RENDER_SERVICE_ID:"srv-dbqctpl6e07s73eri20g"}});
  const other=setup({...config,workerEnv:{NODE_ENV:"production",RENDER_SERVICE_ID:"different"}});
  const body={accountId,decisionId:owner,observedAt:Date.now()-120_000};
  const request={reconcile:true,requestOrigin:"http://vetointelligence.com"};
  assert.equal((await render.notifyWorker(body,request)).status,404);
  assert.equal((await render.notifyWorker(body,{...request,forwardedProto:"https,http"})).status,404);
  assert.equal((await render.notifyWorker(body,{...request,requestOrigin:"http://other.example",forwardedProto:"https"})).status,404);
  assert.equal((await other.notifyWorker(body,{...request,forwardedProto:"https"})).status,404);
  assert.equal((await render.notifyWorker(body,{...request,forwardedProto:"https",token:"x".repeat(50)})).status,404);
  assert.deepEqual(render.calls,[]);
  assert.equal((await render.notifyWorker(body,{...request,forwardedProto:"https"})).status,200);
});

for (const venue of Object.keys(fixtures)) {
  test(venue + " Mainnet Connect proves UID, read-only permissions and seals venue-scoped credentials", async () => {
    const { post, calls, vaultKey, keys } = setup({ venue });
    const response = await post();
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { ok: true, account: { id: accountId, venue, mode: "live", status: "LIVE_PENDING" } });
    assert.deepEqual(calls.slice(1, 3), fixtures[venue].paths.map((path) => ["GET", path]));
    assert.equal(calls[0][2].p_action, "connect");
    const [, row] = calls[3];
    const sealed = Buffer.from(row.encrypted_credentials, "base64");
    assert.equal(sealed[0], 1);
    const decrypt = crypto.createDecipheriv("aes-256-gcm", vaultKey, sealed.subarray(1, 13));
    decrypt.setAAD(Buffer.from("VETO_CHARTS_SPOT_V1:" + owner + ":" + venue + ":live"));
    decrypt.setAuthTag(sealed.subarray(13, 29));
    assert.deepEqual(JSON.parse(Buffer.concat([decrypt.update(sealed.subarray(29)), decrypt.final()])), keys);
  });
}

test("failed identity, permissions, upstream, Vault, auth and throttle never store a connection", async () => {
  for (const [config, body, options, code] of [
    [{}, { accountUid: "123" }, {}, "ACCOUNT_ID_MISMATCH"],
    [{ permissionFixture: { ...perms, enableSpotAndMarginTrading: true } }, {}, {}, "READ_ONLY_PERMISSION_REQUIRED"],
    [{ venue: "bybit", permissionFixture: { retCode: 0, result: { readOnly: 0 } } }, {}, {}, "READ_ONLY_PERMISSION_REQUIRED"],
    [{ venue: "okx", permissionFixture: { code: "0", data: [{ uid, perm: "trade", ip: "192.0.2.1" }] } }, {}, {}, "READ_ONLY_PERMISSION_REQUIRED"],
    [{ venue: "okx" }, { passphrase: "" }, {}, "INVALID_CREDENTIALS"],
    [{}, { venue: "kraken" }, {}, "MAINNET_VENUE_UNSUPPORTED"],
    [{ status: 451 }, {}, {}, "EXCHANGE_ACCOUNT_UNAVAILABLE"],
    [{ vault: false }, {}, {}, "RATE_LIMIT_UNAVAILABLE"],
    [{ rate: false }, {}, {}, "RATE_LIMITED"],
    [{}, {}, { token: false }, "AUTH_REQUIRED"],
    [{}, {}, { origin: "https://other.example" }, "BAD_ORIGIN"],
    [{}, { action: "connect", mode: "live" }, {}, "LIVE_CONNECTION_REQUIRES_SERVER_AUTHORITY"],
    [{}, { action: "submit", accountId, intent: { mode: "live" } }, {}, "LIVE_EXECUTION_REQUIRES_SERVER_AUTHORITY"],
  ]) {
    const { post, calls } = setup(config);
    const response = await post(body, options);
    assert.equal((await response.json()).code, code);
    assert.ok(calls.every(([kind]) => kind === "rpc" || kind === "GET"));
  }
});

test("only a revoked Mainnet connection can be re-enrolled and a concurrent change fails closed", async () => {
 const row = { id: accountId, status: "REVOKED", updated_at: "2026-11-19T12:00:00Z", credential_fingerprint: "old" };
 const active = setup({ databaseRow: { ...row, status: "LIVE_APPROVED" } });
 assert.equal((await active.post()).status, 409);
 assert.equal(active.calls.length, 1);
 const revoked = setup({ databaseRow: row });
 assert.equal((await revoked.post()).status, 201);
 assert.deepEqual(revoked.calls[3][2], { owner_id: owner, venue: "binance", mode: "live", id: row.id,
  status: "REVOKED", updated_at: row.updated_at, credential_fingerprint: row.credential_fingerprint });
 const concurrent = setup({ databaseRow: row, race: true });
 assert.equal((await concurrent.post()).status, 503);
});


const pilotApprovalId = "33333333-3333-4333-8333-333333333333";
const pilotRequest = { accountId, approvalId: pilotApprovalId };
const pilotOrder = () => ({
  venue:"binance",mode:"live",symbol:"BTCUSDT",side:"BUY",quantity:"0.001",limitPrice:"10000",
  clientOrderId:"veto_pilotfixture",decisionId:"44444444-4444-4444-8444-444444444444",
  expiresAt:new Date(Date.now()+60_000).toISOString(),
});

test("ordinary account has no sandbox access; both operator allowlist and server flag are required", async () => {
  const ordinary=setup({testnetFlag:true});
  assert.equal((await (await ordinary.post({action:"connect",mode:"testnet"})).json()).code,"TESTNET_OPERATOR_REQUIRED");
  assert.equal((await (await ordinary.post({action:"quote",accountId})).json()).code,"TESTNET_OPERATOR_REQUIRED");
  assert.equal(ordinary.operatorAccess(owner),false);
  assert.equal(setup({testnetOwners:owner}).operatorAccess(owner),false);
  assert.equal(setup({testnetFlag:true,testnetOwners:owner}).operatorAccess(owner),true);
});

test("Binance pilot requires a matching preview and a committed claim before a single provider POST", async () => {
  const order=pilotOrder();
  const {post,calls}=setup({pilot:order});
  const reviewed=await post({action:"preview-mainnet-pilot",...pilotRequest});
  assert.equal(reviewed.status,200);
  const {pilot}=await reviewed.json();
  assert.equal(pilot.quantity,"0.001");
  const command={action:"execute-mainnet-pilot",...pilotRequest,confirmation:pilot.confirmation};
  assert.equal(await (await post({...command,quantity:"1"})).json().then(x=>x.code),"SPOT_PILOT_APPROVAL_REQUIRED");
  order.quantity="0.002";
  assert.equal(await (await post(command)).json().then(x=>x.code),"SPOT_PILOT_CONFIRMATION_MISMATCH");
  order.quantity="0.001";
  assert.equal(calls.filter(c=>c[0]==="POST").length,0);
  const response=await post(command);
  assert.equal(response.status,200);
  assert.equal((await response.json()).filled,false);
  const relevant=calls.filter(c=>c[0]==="POST"||["vc_live_prepare_spot_pilot_order","vc_live_claim_binance_spot_pilot","vc_live_apply_order_observation"].includes(c[1]));
  assert.deepEqual(relevant.map(c=>c[0]==="POST"?c[0]:c[1]),
    ["vc_live_prepare_spot_pilot_order","vc_live_claim_binance_spot_pilot","POST","vc_live_apply_order_observation"]);
  assert.equal(relevant[1][2].p_intent.quantity,"0.001");
});

test("pilot execution stays closed without release and denied claims never reach a venue", async () => {
  assert.equal(await (await setup().post({action:"execute-mainnet-pilot",...pilotRequest,confirmation:"dead"})).json().then(x=>x.code),
    "MAINNET_PILOT_DISABLED_OR_INVALID");
  const {post,calls}=setup({pilot:pilotOrder(),claimResult:"ORDER_ALREADY_DISPATCHED_OR_TERMINAL"});
  const {pilot}=await (await post({action:"preview-mainnet-pilot",...pilotRequest})).json();
  const denied=await post({action:"execute-mainnet-pilot",...pilotRequest,confirmation:pilot.confirmation});
  assert.equal(denied.status,409);
  assert.equal(calls.filter(c=>c[0]==="POST").length,0);
});

test("ambiguous Mainnet acknowledgement is persisted as unknown with the same order ID", async () => {
  const {post,calls}=setup({pilot:pilotOrder(),outboundState:"UNKNOWN"});
  const {pilot}=await (await post({action:"preview-mainnet-pilot",...pilotRequest})).json();
  const result=await post({action:"execute-mainnet-pilot",...pilotRequest,confirmation:pilot.confirmation});
  assert.equal(result.status,202);
  const receipt=await result.json();
  assert.equal(receipt.clientOrderId,pilot.clientOrderId);
  assert.equal(calls.find(c=>c[1]==="vc_live_apply_order_observation")[2].p_state,"UNKNOWN");
  assert.equal(calls.filter(c=>c[0]==="POST").length,1);
});


test("Binance Spot trade key proves UID, IP restrictions and disallows transfers", async () => {
 const trading={...perms,enableSpotAndMarginTrading:true};
 const probe=(account,restrictions)=>verifySpotCredentials("binance","live",{...credential,expectedAccountUid:uid},
  async (url,init)=>{
   assert.equal(init.method,"GET");
   assert.equal(new URL(url).origin,"https://api.binance.com");
   return Response.json(new URL(url).pathname.endsWith("/account")?account:restrictions);
  });
 const account={canTrade:true,accountType:"SPOT",uid:Number(uid),balances:[]};
 assert.equal(await probe(account,trading),true);
 assert.equal(await probe({...account,uid:12345},trading),false);
 for (const [flag,value] of [["ipRestrict",false],["enableSpotAndMarginTrading",false],["enableWithdrawals",true],["permitsUniversalTransfer",true]])
  assert.equal(await probe(account,{...trading,[flag]:value}),false,flag);
});

const mandateForm={action:"enroll-spot-automation",consent:true,product:"veto",symbol:"BTCUSDT",
 maxNotional:15,dailyNotional:20};
test("owner consent without worker/release cannot send a real order", async ()=>{
 const disabled=setup();
 assert.equal((await disabled.post(mandateForm)).status,503);
 const {post,calls}=setup({automation:true});
 assert.equal((await post({...mandateForm,consent:false})).status,422);
 assert.equal((await post(mandateForm,{token:false})).status,401);
 assert.equal((await post(mandateForm)).status,201);
 const enrollment=calls.find(c=>c[1]==="vc_live_enroll_binance_spot_automation")[2];
 assert.equal(enrollment.p_owner_id,owner);
 assert.equal(enrollment.p_max,15);
 assert.ok(!JSON.stringify(enrollment).includes(credential.apiSecret));
 assert.equal(calls.filter(c=>c[0]==="POST").length,0);
 assert.equal((await post({action:"stop-spot-automation",accountId})).status,200);
});

test("only the authorized worker can send an admitted signal, without per-order browser confirmation", async ()=>{
 const pilot={...pilotOrder(),automationMandateId:owner};
 const {post,notifyWorker,calls}=setup({automation:true,pilot});
 const signal={accountId,strategyVersion:"test-v1",decisionId:pilot.decisionId,
  observedAt:Date.now(),symbol:pilot.symbol,side:pilot.side,quantity:pilot.quantity,limitPrice:pilot.limitPrice};
 assert.equal((await post({action:"preview-mainnet-pilot",...pilotRequest})).status,409);
 assert.equal((await notifyWorker(signal,{token:"fixture"})).status,404);
 assert.equal((await notifyWorker(signal,{origin:"https://example.com"})).status,404);
 assert.equal((await notifyWorker({...signal,observedAt:Date.now()-60_000})).status,409);
 assert.equal((await notifyWorker(signal)).status,200);
 assert.equal((await notifyWorker(signal)).status,409);
 assert.deepEqual(calls.filter(c=>c[0]==="POST" || c[1]==="vc_live_prepare_spot_pilot_order" || c[1]==="vc_live_claim_managed_spot")
  .map(c=>c[0]==="POST"?"POST":c[1]),["vc_live_prepare_spot_pilot_order","vc_live_claim_managed_spot","POST"]);
});


test("futures preview validates auth, market approval and an owner-scoped connected fee account",async()=>{
 const perpetualMarket={venue:"binance",base:"BTC",instrument:"BTCUSDT",settlement:"USDT",quoteCurrency:"USDT",
  quantityUnit:"BASE",basePerUnit:"1",quantityStep:"0.001",minimumQuantity:"0.001",maximumQuantity:"100",
  minimumNotional:"5",priceTick:"0.1",sizeDecimals:null,maximumLeverage:null,leverageStep:null,
  markPrice:"100",fundingRate:"0.001"};
 const marketQuery={action:"preview-perpetual",view:"market",venue:"binance",base:"BTC"};
 const {post,calls}=setup({pilot:pilotOrder(),perpetualMarket});
 assert.equal((await post(marketQuery,{token:false})).status,401);
 const throttled=setup({perpetualMarket,rate:false});
 assert.equal((await throttled.post(marketQuery)).status,429);
 const disabled=setup({perpetualMarket,perpetualDataEnabled:false});
 assert.equal((await (await disabled.post(marketQuery)).json()).code,"PERPETUAL_VENUE_DISABLED");
 const market=await (await post(marketQuery)).json();
 assert.equal(market.market.markPrice,"100");
 assert.equal(market.tradingAuthorized,false);
 const order={action:"preview-perpetual",venue:"binance",base:"BTC",side:"LONG",availableMargin:"100",
  lossBudget:"10",stopPrice:"95",leverage:"2",exitSlippageBps:"0",fundingSettlements:2,accountId};
 const valid=await (await post({...order,feeSource:"connected"})).json();
 assert.equal(valid.ok,true);
 assert.equal(valid.takerFeeBps,"5.5");
 assert.equal(valid.accountSettings.leverage,"2");
 assert.equal(valid.tradingAuthorized,false);
 assert.equal((await (await post({...order,venue:"bybit",feeSource:"connected"})).json()).code,"PERPETUAL_ACCOUNT_UNAVAILABLE");
 assert.equal(calls.filter(c=>c[0]==="perpetual-fee").length,1);
 assert.equal(calls.filter(c=>c[0]==="POST").length,0);
 assert.ok(calls.filter(c=>c[1]==="vc_live_rate_limit").every(c=>c[2].p_action==="quote"));
});
