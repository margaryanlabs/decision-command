import { createFileRoute } from "@tanstack/react-router";
import { handleVetoPublicMcpRpc, type McpReadTarget } from "@/domain/veto-public-mcp";

const HEADERS={
  "Cache-Control":"no-store",
  "Content-Type":"application/json; charset=utf-8",
  "X-Content-Type-Options":"nosniff",
};
const BASE="https://veto-decision-command.vercel.app";
const FILES:Record<McpReadTarget,string>={
  wire:"/intelligence/veto-editorial-wire.json",
  archive:"/intelligence/veto-last-observed-data.json",
};
async function loadPublished(target:McpReadTarget):Promise<unknown>{
  // Pinned same-owned public static assets, never forwards arbitrary URL or
  // request headers. No SSRF, Supabase service key, private auth or DB load.
  const res=await fetch(BASE+FILES[target],{signal:AbortSignal.timeout(5000),headers:{"Accept":"application/json"}});
  if(!res.ok)throw new Error("PUBLIC_SNAPSHOT_UNAVAILABLE");
  const text=await res.text();
  if(text.length>60_000)throw new Error("PUBLIC_SNAPSHOT_TOO_LARGE");
  return JSON.parse(text) as unknown;
}
async function onPost(request:Request):Promise<Response>{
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
    GET:async()=>new Response("MCP server accepts JSON-RPC POST only",{status:405,headers:{"Allow":"POST","Cache-Control":"no-store"}}),
  }},
});
