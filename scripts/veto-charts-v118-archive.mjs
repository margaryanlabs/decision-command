/**
 * VETO V118 — no-secret, read-only, public-Paper checkpoint archiver.
 *
 * GitHub Actions runs on main; this script is checked out from the Charts
 * release branch. It NEVER reads private account rows, positions, or fills.
 * The project Supabase publishable key is intentionally not privileged.
 *
 * Copies are stored in a separate private GitHub branch; they provide a
 * second-provider checkpoint but are NOT WORM / administrator-immutable.
 */
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";

export const CHECKPOINT_BRANCH="audit/veto-charts-checkpoints";
export const CHECKPOINT_DIRECTORY="docs/veto-paper-checkpoints";
const HEX64=/^[0-9a-f]{64}$/;
const HEX12=/^[0-9a-f]{12}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYMBOL=/^[A-Z0-9_-]{2,16}$/;
const STRATEGY=/^[A-Z0-9_]{2,40}$/;

export function sha256(value){
 return createHash("sha256").update(value,"utf8").digest("hex");
}
export function validatePublicHeads(raw){
 if(!Array.isArray(raw)||raw.length<1||raw.length>40)
  throw Error("PUBLIC_HEADS_MISSING_OR_UNBOUNDED");
 const seen=new Set();
 const heads=raw.map(row=>{
  if(!row||typeof row!=="object"||!UUID.test(row.run_id)||
    !STRATEGY.test(row.strategy)||!SYMBOL.test(row.symbol)||
    !Number.isSafeInteger(row.seq)||row.seq<1||
    !HEX64.test(row.head_hash)||!HEX64.test(row.execution_policy_hash)||
    !(row.evaluator_source_tag===null||HEX12.test(row.evaluator_source_tag))||
    typeof row.last_event_slot!=="string"||
    !Number.isFinite(Date.parse(row.last_event_slot)))
   throw Error("INVALID_PUBLIC_HEAD_PAYLOAD");
  if(seen.has(row.run_id))throw Error("DUPLICATE_PUBLIC_RUN");
  seen.add(row.run_id);
  return {
   run_id:row.run_id.toLowerCase(),strategy:row.strategy,symbol:row.symbol,
   seq:row.seq,head_sha256:row.head_hash,
   execution_policy_sha256:row.execution_policy_hash,
   evaluator_source_tag:row.evaluator_source_tag,
   last_event_slot:new Date(row.last_event_slot).toISOString(),
  };
 });
 return heads.sort((a,b)=>a.run_id.localeCompare(b.run_id));
}
export function verifyMonotonic(previous,heads){
 if(!previous)return;
 if(previous.schema_version!==1||previous.type!=="VETO_PUBLIC_PAPER_CHECKPOINT_INDEX"||
    !HEX64.test(previous.snapshot_sha256)||!Array.isArray(previous.runs))
  throw Error("INVALID_PREVIOUS_INDEX");
 const now=new Map(heads.map(r=>[r.run_id,r]));
 for(const earlier of previous.runs){
  const current=now.get(earlier.run_id);
  if(!current)throw Error("PUBLIC_RUN_REMOVED_REQUIRES_PRIVACY_REVIEW");
  if(current.seq<earlier.seq)throw Error("CHECKPOINT_SEQUENCE_ROLLBACK");
  if(current.seq===earlier.seq&&current.head_sha256!==earlier.head_sha256)
   throw Error("CHECKPOINT_SAME_SEQUENCE_HASH_MISMATCH");
 }
}
export function createCheckpoint(heads,at,previous){
 const capturedAt=at.toISOString();
 const snapshot={
  schema_version:1,type:"VETO_PUBLIC_PAPER_GITHUB_CHECKPOINT_V118",
  captured_at_utc:capturedAt,
  source:"Supabase public RLS-protected read-only head feed",
  scope:"Only public Paper bot IDs and SHA-256 chain heads. No user positions, fills or wallet data.",
  limitations:[
   "GitHub repository commits are separate from Supabase, but not WORM or administrator-immutable",
   "Only the latest chain head is exported; DB integrity verification remains separate",
   "No historical events before V117 were backfilled or cryptographically attested",
   "A checkpoint does not prove strategy profitability or qualify Real Trading",
  ],
  previous_snapshot_sha256:previous?.snapshot_sha256??null,
  runs:heads,
 };
 const digest=sha256(JSON.stringify(snapshot));
 const date=capturedAt.slice(0,10);
 const safeTime=capturedAt.replace(/[:-]/g,"").replace(/\.\d{3}Z$/,"Z");
 const path=`${CHECKPOINT_DIRECTORY}/${date.slice(0,4)}/${date.slice(5,7)}/${safeTime}.json`;
 return {snapshot,digest,path};
}
function ensureEnvironment(env){
 const repository=env.GITHUB_REPOSITORY||"";
 if(!/^[-\w.]+\/[-\w.]+$/.test(repository))
  throw Error("GITHUB_REPOSITORY_REQUIRED");
 if(!env.GITHUB_TOKEN)throw Error("GITHUB_TOKEN_REQUIRED");
 const apiKey=env.VETO_SUPABASE_PUBLISHABLE_KEY;
 if(!apiKey||!(apiKey.startsWith("sb_publishable_")||apiKey.startsWith("eyJ")))
  throw Error("PUBLISHABLE_SUPABASE_KEY_REQUIRED");
 return {repository,apiKey,token:env.GITHUB_TOKEN};
}
async function requestJSON(fetcher,url,opts={}){
 const response=await fetcher(url,{...opts,signal:AbortSignal.timeout(20000)});
 if(response.status===404)return null;
 if(!response.ok){
  const message=(await response.text()).slice(0,300);
  throw Error(`REMOTE_HTTP_${response.status}:${message}`);
 }
 return await response.json();
}
async function readGitContent(fetcher,base,token,path){
 const uri=`${base}/contents/${path}?ref=${encodeURIComponent(CHECKPOINT_BRANCH)}`;
 const result=await requestJSON(fetcher,uri,{headers:{
  "Accept":"application/vnd.github+json",
  "Authorization":`Bearer ${token}`,
  "X-GitHub-Api-Version":"2022-11-28",
 }});
 if(!result)return null;
 if(result.type!=="file"||typeof result.content!=="string"||
  typeof result.sha!=="string")throw Error("INVALID_GITHUB_CONTENT_RESPONSE");
 const content=Buffer.from(result.content.replace(/\s/g,""),"base64").toString("utf8");
 return {value:JSON.parse(content),sha:result.sha};
}
async function writeGitFile(fetcher,base,token,path,value,sha=null){
 const url=`${base}/contents/${path}`;
 const body={message:`audit(paper): V118 public checkpoint ${path.split("/").at(-1)}`,
  content:Buffer.from(JSON.stringify(value,null,2)+"\n","utf8").toString("base64"),
  branch:CHECKPOINT_BRANCH,...(sha?{sha}:{})};
 const result=await requestJSON(fetcher,url,{method:"PUT",headers:{
  "Accept":"application/vnd.github+json",
  "Authorization":`Bearer ${token}`,
  "X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json",
 },body:JSON.stringify(body)});
 if(!result?.commit?.sha)throw Error("GITHUB_CHECKPOINT_COMMIT_NOT_CONFIRMED");
 return result.commit.sha;
}
export async function archivePublicHeads({
 env=process.env,fetcher=globalThis.fetch,now=new Date(),
}={}){
 const {repository,apiKey,token}=ensureEnvironment(env);
 const supabaseUrl="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
 const feedUrl=supabaseUrl+"/rest/v1/veto_chart_paper_public_audit_heads"+
  "?select=run_id,strategy,symbol,seq,head_hash,execution_policy_hash,"+
  "evaluator_source_tag,last_event_slot&order=run_id.asc";
 const rows=await requestJSON(fetcher,feedUrl,{headers:{"apikey":apiKey,
  "Accept":"application/json","Cache-Control":"no-store"}});
 const heads=validatePublicHeads(rows);
 const gitBase=`https://api.github.com/repos/${repository}`;
 const indexPath=`${CHECKPOINT_DIRECTORY}/index.json`;
 const previous=await readGitContent(fetcher,gitBase,token,indexPath);
 verifyMonotonic(previous?.value??null,heads);
 const {snapshot,digest,path}=createCheckpoint(heads,now,previous?.value??null);
 const already=await readGitContent(fetcher,gitBase,token,path);
 if(already){
  if(sha256(JSON.stringify(already.value))!==digest)
   throw Error("ARCHIVE_PATH_COLLISION_OR_TAMPERING");
  return {status:"ALREADY_ARCHIVED",path,digest,runs:heads.length};
 }
 if(env.VETO_CHECKPOINT_DRY_RUN==="1"){
  return {status:"DRY_RUN",path,digest,runs:heads.length};
 }
 const commit=await writeGitFile(fetcher,gitBase,token,path,snapshot);
 const index={
  schema_version:1,type:"VETO_PUBLIC_PAPER_CHECKPOINT_INDEX",
  snapshot_path:path,snapshot_sha256:digest,captured_at_utc:snapshot.captured_at_utc,
  runs:heads.map(({run_id,seq,head_sha256})=>({run_id,seq,head_sha256})),
 };
 const indexCommit=await writeGitFile(fetcher,gitBase,token,indexPath,index,previous?.sha);
 return {status:"ARCHIVED",path,digest,runs:heads.length,commit,indexCommit};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 archivePublicHeads().then(result=>{
  console.log(JSON.stringify(result,null,2));
 }).catch(error=>{
  console.error("VETO_CHECKPOINT_FAIL_CLOSED",error instanceof Error?error.message:error);
  process.exitCode=1;
 });
}
