import "@tanstack/react-start/server-only";
import {vetoChartsPublicServerConfig} from "@/lib/veto-charts-auth.server";
import {readBoundedEvidence} from "@/lib/veto-bounded-evidence";

const asRecord = (value:unknown) => value && typeof value==="object" && !Array.isArray(value)
  ?value as Record<string,unknown>:null;
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readHelixPaperEvidence(request:Request, owner:string, symbol:unknown, interval:unknown, runId:unknown) {
  const config=vetoChartsPublicServerConfig();
  const bearer=request.headers.get("authorization");
  if (!config||!bearer||interval!=="4h"||(symbol!=="BTCUSDT"&&symbol!=="ETHUSDT")) return [];
  if (runId!==undefined && (typeof runId!=="string" || !idPattern.test(runId))) return [];
  const header={apikey:config.publishableKey,Authorization:bearer,Accept:"application/json"};
  const asset=symbol.slice(0,-4);

  async function read(table:string, query:Record<string,string>):Promise<unknown[]> {
    const url=new URL("/rest/v1/"+table,config!.url);
    url.search=new URLSearchParams(query).toString();
    const response=await fetch(url,{headers:header,signal:AbortSignal.timeout(4_000),redirect:"error",cache:"no-store"});
    return readBoundedEvidence(response,Number(query["limit"]));
  }

  try {
    const runs=await read("vc_helix_paper_runs",{
      select:"id,owner_user_id",owner_user_id:"eq."+owner,symbol:"in.("+asset+","+symbol+")",order:"updated_at.desc",limit:"4",
      ...(typeof runId==="string"?{id:"eq."+runId}:{}),
    });
    const ids=runs.flatMap(row=>{
      const run=asRecord(row);
      return run?.["owner_user_id"]===owner && typeof run["id"]==="string" && idPattern.test(run["id"]) &&
        (runId===undefined||run["id"]===runId)?[run["id"]]:[];
    });
    if (!ids.length) return [];
    const events=await read("vc_helix_paper_ticks",{
      select:"run_id,captured_at,exchange_at,chain_hash,event_jsonb",
      run_id:"in.("+ids.join(",")+")",order:"captured_at.desc",limit:"12",
    });
    return events.flatMap(row=>{
      const event=asRecord(row);
      const journal=asRecord(event?.["event_jsonb"]);
      const action=journal?.["action"], reason=journal?.["reason"];
      const observed=event?.["exchange_at"], captured=event?.["captured_at"], hash=event?.["chain_hash"];
      if (typeof event?.["run_id"]!=="string" || !ids.includes(event["run_id"]) ||
          (action!=="WAIT"&&action!=="NO_TRADE") || typeof reason!=="string" || !/^[A-Z0-9_]{2,64}$/.test(reason) ||
          typeof observed!=="string"||!Number.isFinite(Date.parse(observed))||
          typeof captured!=="string"||!Number.isFinite(Date.parse(captured))||
          Date.parse(observed)>Date.parse(captured)||Date.parse(captured)>Date.now()||
          typeof hash!=="string"||!/^[a-f0-9]{64}$/.test(hash)) return [];
      return [{verdict:action,reason_code:reason,observed_at:observed,available_at:captured,evidence_hash:hash}];
    }).slice(0,6);
  } catch {
    return [];
  }
}
