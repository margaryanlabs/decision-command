import { createFileRoute } from "@tanstack/react-router";
import { handleVetoPublicMcpRpc, type McpReadTarget } from "@/domain/veto-public-mcp";
import { resolvePublicSupabaseConfig } from "@/lib/supabase-public-config";
import { fetchVetoPublicReadout } from "@/lib/veto-public-readout.server";
import { fetchVetoPublicPipelineReadout } from "@/lib/veto-public-pipeline.server";
import { vetoMcpOriginAllowed, vetoMcpForbiddenOrigin } from "@/domain/veto-mcp-origin";

const HEADERS={
  "Cache-Control":"no-store",
  "Content-Type":"application/json; charset=utf-8",
  "X-Content-Type-Options":"nosniff",
};
const BASE="https://veto-decision-command.vercel.app";
const FILES:Record<Exclude<McpReadTarget,"health"|"readout"|"pipeline">,string>={
  wire:"/intelligence/veto-editorial-wire.json",
  archive:"/intelligence/veto-last-observed-data.json",
};

// Public PostgREST views are already used by the anonymous VETO website.
// Fixed columns and URLs, browser-safe publishable key only. No service_role or
// session token, arbitrary path, DB RPC, customer account or trading transport.
const HEALTH_PATHS={
  heartbeat:"/veto_runtime_health_latest?select=status,heartbeat_at,last_market_event_at,last_signal_at&order=heartbeat_at.desc&limit=1",
  states:"/veto_market_state_latest?select=symbol,event_ts,market_state,data_quality_score,data_quality_status&order=symbol.asc&limit=15",
} as const;
let cachedHealth:{at:number;payload:unknown}|null=null;
let pendingHealth:Promise<unknown>|null=null;
async function getPublicViewRows(path:string):Promise<unknown[]> {
  const config=resolvePublicSupabaseConfig(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
  const response=await fetch(config.url+"/rest/v1"+path,{
    headers:{"apikey":config.publishableKey,"Accept":"application/json"},
    signal:AbortSignal.timeout(4_000),
    cache:"no-store",
  });
  if(!response.ok)throw new Error("PUBLIC_READ_MODEL_UNAVAILABLE");
  const text=await response.text();
  if(text.length>25_000)throw new Error("PUBLIC_READ_MODEL_TOO_LARGE");
  const data:unknown=JSON.parse(text);
  if(!Array.isArray(data)||data.length>25||data.some(x=>!x||typeof x!=="object"||Array.isArray(x)))
    throw new Error("PUBLIC_READ_MODEL_INVALID");
  return data;
}
async function getCachedHealth():Promise<unknown> {
  if(cachedHealth && Date.now()-cachedHealth.at < 8_000) return cachedHealth.payload;
  if(pendingHealth) return pendingHealth;
  pendingHealth=Promise.all([getPublicViewRows(HEALTH_PATHS.heartbeat),getPublicViewRows(HEALTH_PATHS.states)])
    .then(([heartbeats,states])=>{
      const payload={heartbeats,states};
      cachedHealth={at:Date.now(),payload};
      return payload;
    }).finally(()=>{pendingHealth=null;});
  return pendingHealth;
}
async function loadPublished(target:McpReadTarget,symbol?:string):Promise<unknown>{
  if(target==="health")return getCachedHealth();
  if(target==="readout")return fetchVetoPublicReadout(symbol??"");
  if(target==="pipeline")return fetchVetoPublicPipelineReadout(symbol);
  // Pinned same-owned public static assets, never forwards arbitrary URL or
  // request headers. No SSRF, Supabase service key, private auth or DB load.
  const res=await fetch(BASE+FILES[target],{signal:AbortSignal.timeout(5000),headers:{"Accept":"application/json"}});
  if(!res.ok)throw new Error("PUBLIC_SNAPSHOT_UNAVAILABLE");
  const text=await res.text();
  if(text.length>60_000)throw new Error("PUBLIC_SNAPSHOT_TOO_LARGE");
  return JSON.parse(text) as unknown;
}
async function onPost(request:Request):Promise<Response>{
  if (!vetoMcpOriginAllowed(request)) return vetoMcpForbiddenOrigin();
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return Response.json({jsonrpc:"2.0",id:null,error:{code:-32700,message:"JSON required"}},{status:415,headers:HEADERS});
  const length=Number(request.headers.get("content-length"));
  if(Number.isFinite(length)&&length>12_000)return Response.json({error:"BODY_TOO_LARGE"},{status:413,headers:HEADERS});
  const reader=request.body?.getReader();
  if(!reader)return Response.json({error:"BODY_REQUIRED"},{status:400,headers:HEADERS});
  let total=0;const chunks:Uint8Array[]=[];
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>12_000){await reader.cancel();return Response.json({error:"BODY_TOO_LARGE"},{status:413,headers:HEADERS});}
    chunks.push(value);
  }
  const bytes=new Uint8Array(total);let off=0;
  for(const item of chunks){bytes.set(item,off);off+=item.length;}
  let body:unknown;
  try{body=JSON.parse(new TextDecoder().decode(bytes));}
  catch{return Response.json({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}},{status:400,headers:HEADERS});}
  const result=await handleVetoPublicMcpRpc(body,loadPublished);
  if(result===null)return new Response(null,{status:202,headers:{"Cache-Control":"no-store"}});
  return Response.json(result,{headers:HEADERS});
}
export const Route=createFileRoute("/mcp")({
  server:{handlers:{
    POST:async({request})=>onPost(request),
    GET:async({request})=>vetoMcpOriginAllowed(request)
      ? new Response("MCP server accepts JSON-RPC POST only",{status:405,headers:{"Allow":"POST","Cache-Control":"no-store"}})
      : vetoMcpForbiddenOrigin(),
  }},
});
