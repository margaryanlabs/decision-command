import { buildVetoPublicPipelineReadout } from "@/domain/veto-public-pipeline-readout";
import { resolvePublicSupabaseConfig } from "@/lib/supabase-public-config";
import { createVetoPublicReadBackpressure } from "@/domain/veto-public-read-backpressure";

const config=resolvePublicSupabaseConfig(
  import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);
// Fixed public columns, an allowlisted asset set, a bounded 40-row projection.
// No caller-controlled URL, secret service role or personal records.
const PATH="/veto_data_health_latest?select=dataset,instrument_id,status,observed_at,updated_at,stale_after_seconds&dataset=in.(orderbook,features,market,decision)&instrument_id=in.(BTC,ETH,SOL,BNB,XRP,DOGE,AVAX,LINK,SUI,AAVE)&order=instrument_id.asc,dataset.asc&limit=40";
const backpressure=createVetoPublicReadBackpressure(12_000);
let pending:Promise<unknown>|null=null;
async function loadPublicPipelineRows():Promise<unknown> {
  if(pending)return pending;
  const task=backpressure.run(async()=>{
    const response=await fetch(config.url+"/rest/v1"+PATH,{
    cache:"no-store",signal:AbortSignal.timeout(5_000),
    headers:{apikey:config.publishableKey,Accept:"application/json"},
  });
  if(!response.ok)throw new Error("PUBLIC_PIPELINE_HTTP_"+response.status);
  const text=await response.text();
  if(text.length>35_000)throw new Error("PUBLIC_PIPELINE_TOO_LARGE");
    return JSON.parse(text) as unknown;
  });
  pending=task;
  try{return await task;}finally{if(pending===task)pending=null;}
}
export async function fetchVetoPublicPipelineReadout(symbol?:string) {
  const rows=await loadPublicPipelineRows();
  const packet=buildVetoPublicPipelineReadout(rows,Date.now(),symbol);
  if(!packet)throw new Error("PUBLIC_PIPELINE_INVALID");
  return packet;
}
