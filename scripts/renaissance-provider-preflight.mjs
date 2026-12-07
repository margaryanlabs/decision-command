#!/usr/bin/env node
// RENAISSANCE foundation: internal provider diagnostics only.
// Never logs credentials, provider response bodies, quotes, or raw exceptions.
// Config-only by default. --live uses at most one market-data request and one key metadata request.
// A successful probe is NOT a license, inference, financial coverage or production readiness receipt.
function classifyTwelve(status, payload) {
  const code = typeof payload?.code === "number" ? payload.code : status;
  if (status === 401 || code === 401) return "AUTH_REJECTED";
  if (status === 403 || code === 403) return "ACCESS_DENIED";
  if (status === 429 || code === 429) return "RATE_LIMITED";
  if (status !== 200 || payload?.status === "error") return "PROVIDER_UNAVAILABLE";
  if (payload?.meta?.symbol !== "EUR/USD" || payload?.meta?.interval !== "1day") return "IDENTITY_UNVERIFIED";
  if (!Array.isArray(payload.values) || payload.values.length !== 2) return "SCHEMA_UNVERIFIED";
  const dates = new Set();
  for (const v of payload.values) {
    if (typeof v?.datetime !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v.datetime) ||
        dates.has(v.datetime)) return "SCHEMA_UNVERIFIED";
    dates.add(v.datetime);
    const prices = ["open","high","low","close"].map(k => {
      const x = v[k];
      return typeof x === "number" || (typeof x === "string" && x.trim() !== "") ? Number(x) : NaN;
    });
    const [o,h,l,c] = prices;
    if (prices.some(x => !Number.isFinite(x) || x <= 0) ||
        h < Math.max(o,c) || l > Math.min(o,c)) return "SCHEMA_UNVERIFIED";
  }
  return "INTERNAL_SAMPLE_OK";
}

function classifyRouter(status, payload) {
  if (status === 401) return "AUTH_REJECTED";
  if (status === 403) return "ACCESS_DENIED";
  if (status === 429) return "RATE_LIMITED";
  if (status !== 200) return "PROVIDER_UNAVAILABLE";
  const d = payload?.data;
  if (!d || typeof d !== "object" || Array.isArray(d) || typeof d.label !== "string" ||
      typeof d.usage !== "number" || !Number.isFinite(d.usage) || d.usage < 0) return "SCHEMA_UNVERIFIED";
  return "KEY_METADATA_OK";
}

async function requestJson(url, headers, fetcher = fetch) {
  let reader;
  try {
    const response = await fetcher(url, {method:"GET",headers:{Accept:"application/json",...headers},
      signal:AbortSignal.timeout(8000),redirect:"error",cache:"no-store"});
    if (!response.body) return {status:response.status,payload:null};
    reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8",{fatal:true});
    let bytes = 0, body = "";
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.length;
      if (bytes > 65536) {await reader.cancel();return {status:response.status,payload:null};}
      body += decoder.decode(chunk.value,{stream:true});
    }
    body += decoder.decode();
    try {return {status:response.status,payload:JSON.parse(body)};}
    catch {return {status:response.status,payload:null};}
  } catch {return {status:0,payload:null};}
  finally {reader?.releaseLock();}
}

async function runPreflight(env, live, request = requestJson) {
  const configured = name => typeof env[name] === "string" && env[name].trim().length > 0;
  const twelveName = "VETO_CHARTS_TWELVEDATA_API_KEY";
  const routerName = "OPENROUTER_API_KEY";
  const rows = [
    {provider:"Twelve Data",variable:twelveName,keyConfigured:configured(twelveName),
     displayGateConfigured:env.VETO_CHARTS_MULTI_ASSET_DISPLAY_LICENSE_APPROVED === "true",
     status:configured(twelveName)?"NOT_PROBED":"KEY_MISSING"},
    {provider:"OpenRouter",variable:routerName,keyConfigured:configured(routerName),
     status:configured(routerName)?"NOT_PROBED":"KEY_MISSING"},
    {provider:"FRED",variable:"VETO_FRED_API_KEY",keyConfigured:configured("VETO_FRED_API_KEY"),
     status:configured("VETO_FRED_API_KEY")?"NOT_PROBED":"KEY_MISSING"}
  ];
  if (live && rows[0].keyConfigured) {
    const r = await request("https://api.twelvedata.com/time_series?symbol=EUR%2FUSD&interval=1day&outputsize=2&format=JSON",
      {Authorization:"apikey "+env[twelveName].trim()});
    rows[0].status = classifyTwelve(r.status,r.payload);
  }
  if (live && rows[1].keyConfigured) {
    const r = await request("https://openrouter.ai/api/v1/key",{Authorization:"Bearer "+env[routerName].trim()});
    rows[1].status = classifyRouter(r.status,r.payload);
  }
  return {mode:live?"INTERNAL_READ_ONLY_PROBE":"CONFIG_ONLY",publicDisplayApproved:false,
    inferenceTested:false,marketCoverageVerified:false,rows};
}

async function selfTest() {
  let passed = 0;
  const check = (actual, expected) => {
    if (actual !== expected) throw Error("PREFLIGHT_FIXTURE_FAILED_"+(passed+1));
    passed++;
  };
  const bar = datetime => ({datetime,open:"1.1",high:"1.2",low:"1.0",close:"1.15"});
  const payload = {meta:{symbol:"EUR/USD",interval:"1day"},values:[bar("2026-12-01"),bar("2026-12-02")]};
  check(classifyTwelve(200,payload),"INTERNAL_SAMPLE_OK");
  check(classifyTwelve(200,{status:"error",code:401}),"AUTH_REJECTED");
  check(classifyTwelve(403,null),"ACCESS_DENIED");
  check(classifyTwelve(200,{status:"error",code:429}),"RATE_LIMITED");
  check(classifyTwelve(200,{...payload,meta:{symbol:"USD/EUR",interval:"1day"}}),"IDENTITY_UNVERIFIED");
  check(classifyTwelve(200,{...payload,values:[bar("2026-12-01"),bar("2026-12-01")]}),"SCHEMA_UNVERIFIED");
  check(classifyTwelve(200,{...payload,values:[bar("2026-12-01"),{...bar("2026-12-02"),high:"0.5"}]}),"SCHEMA_UNVERIFIED");
  check(classifyRouter(200,{data:{label:"fixture",usage:0}}),"KEY_METADATA_OK");
  check(classifyRouter(401,null),"AUTH_REJECTED");
  check(classifyRouter(200,{data:{label:"fixture",usage:"0"}}),"SCHEMA_UNVERIFIED");
  let calls = 0;
  const env = {VETO_CHARTS_TWELVEDATA_API_KEY:"fixture-secret-1",OPENROUTER_API_KEY:"fixture-secret-2"};
  const mock = async (url,headers) => {
    calls++;
    if (url.startsWith("https://api.twelvedata.com/")) {
      check(headers.Authorization,"apikey fixture-secret-1");
      return {status:200,payload};
    }
    check(headers.Authorization,"Bearer fixture-secret-2");
    return {status:200,payload:{data:{label:"fixture",usage:0}}};
  };
  const config = await runPreflight(env,false,mock);
  check(calls,0); check(config.rows[0].status,"NOT_PROBED");
  const result = await runPreflight(env,true,mock);
  check(calls,2);check(result.rows[0].status,"INTERNAL_SAMPLE_OK");check(result.rows[1].status,"KEY_METADATA_OK");
  check(result.publicDisplayApproved,false);check(result.inferenceTested,false);
  check(JSON.stringify(result).includes("fixture-secret"),false);
  await runPreflight({},true,mock);check(calls,2);
  return passed;
}

const args = process.argv.slice(2);
if (args.length > 1 || args.some(x => x !== "--live" && x !== "--self-test")) {
  process.stderr.write("Usage: node scripts/renaissance-provider-preflight.mjs [--live|--self-test]\n");
  process.exitCode = 2;
} else if (args[0] === "--self-test") {
  const assertions = await selfTest();
  process.stdout.write(JSON.stringify({status:"PASS",assertions})+"\n");
} else {
  const report = await runPreflight(process.env,args[0] === "--live");
  process.stdout.write(JSON.stringify(report,null,2)+"\n");
}
