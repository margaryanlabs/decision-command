/**
 * VETO Charts V118 / cron-export of PUBLIC paper hash chain headers.
 * A GitHub checkpoint is outside Supabase, but GitHub commits can be changed
 * by repository administrators. This is NOT immutable/WORM archival.
 *
 * Requires only a Supabase publishable/anon key (never service_role).
 * GitHub Actions GITHUB_TOKEN commits to a separate audit branch.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {fileURLToPath,pathToFileURL} from "node:url";

const PROJECT="zomtqhwbkzvgbaxfzxvs";
const REPO="margaryanlabs/decision-command";
const AUDIT_BRANCH="audit/veto-paper-checkpoints";
const BASELINE=new URL("../docs/charts-release/v117-public-chain-checkpoint-20261110.json",import.meta.url);
const HEAD_FIELDS="run_id,seq,strategy,symbol,event_slot,event_hash,previous_hash,execution_policy_hash,evaluator_source_tag";
const PAGE=700,MAX_EVENTS_PER_RUN=25000;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const ZERO="0".repeat(64);
export const sha256=(text)=>createHash("sha256").update(text).digest("hex");

export function validateHeader(h){
 assert.ok(h&&typeof h==="object","INVALID_PUBLIC_HASH_ROW");
 assert.match(h.run_id,UUID,"INVALID_RUN_ID");
 assert.ok(Number.isSafeInteger(h.seq)&&h.seq>0,"INVALID_SEQ");
 assert.equal(typeof h.strategy,"string");
 assert.equal(typeof h.symbol,"string");
 assert.ok(Number.isFinite(Date.parse(h.event_slot)),"INVALID_EVENT_TIME");
 assert.match(h.event_hash,HEX64,"INVALID_HEAD_HASH");
 assert.match(h.previous_hash,HEX64,"INVALID_PREVIOUS_HASH");
 assert.match(h.execution_policy_hash,HEX64,"INVALID_POLICY_HASH");
 assert.ok(h.evaluator_source_tag===null||/^[a-f0-9]{12}$/.test(h.evaluator_source_tag),"INVALID_SOURCE_TAG");
 return {run_id:h.run_id,seq:h.seq,strategy:h.strategy,symbol:h.symbol,
  event_slot:h.event_slot,event_hash:h.event_hash,previous_hash:h.previous_hash,
  execution_policy_hash:h.execution_policy_hash,evaluator_source_tag:h.evaluator_source_tag};
}
export function verifySegment(previous,rows,expectedHead){
 assert.ok(previous&&typeof previous==="object","MISSING_ANCHOR");
 assert.ok(Number.isSafeInteger(previous.seq)&&previous.seq>=0,"BAD_ANCHOR_SEQ");
 assert.match(previous.hash,HEX64,"BAD_ANCHOR_HASH");
 let seq=previous.seq,hash=previous.hash;
 for(const input of rows){
  const row=validateHeader(input);
  assert.equal(row.run_id,expectedHead.run_id,"RUN_ID_CROSSOVER");
  assert.equal(row.seq,seq+1,"MISSING_OR_DUPLICATE_CHAIN_SEQUENCE");
  assert.equal(row.previous_hash,hash,"BROKEN_CHAIN_LINK");
  seq=row.seq;hash=row.event_hash;
 }
 assert.ok(seq<=expectedHead.seq,"CHAIN_AHEAD_OF_HEAD");
 if(seq===expectedHead.seq)assert.equal(hash,expectedHead.event_hash,"HEAD_CHANGED_DURING_EXPORT");
 return {seq,hash};
}

function config(){
 const url=process.env.VETO_SUPABASE_URL??`https://${PROJECT}.supabase.co`;
 const key=process.env.VETO_SUPABASE_PUBLISHABLE_KEY??
  process.env.VETO_SUPABASE_ANON_KEY??"";
 const token=process.env.GITHUB_TOKEN??"";
 const repository=process.env.GITHUB_REPOSITORY??REPO;
 assert.equal(repository,REPO,"WRONG_GITHUB_REPOSITORY");
 assert.equal(url,`https://${PROJECT}.supabase.co`,"UNTRUSTED_SUPABASE_HOST");
 assert.ok(key.length>15,"MISSING_VETO_SUPABASE_ANON_KEY");
 assert.ok(token.length>15,"MISSING_GITHUB_TOKEN");
 assert.equal(process.env.VETO_CHECKPOINT_BRANCH??AUDIT_BRANCH,AUDIT_BRANCH,"WRONG_AUDIT_BRANCH");
 return {url,key,token};
}
async function supabaseGet(c,table,search){
 const url=new URL(`${c.url}/rest/v1/${table}`);
 for(const [k,v] of Object.entries(search))url.searchParams.set(k,String(v));
 const response=await fetch(url,{headers:{
  "apikey":c.key,
  ...(c.key.startsWith("eyJ")?{"Authorization":`Bearer ${c.key}`}:{}),
  // sb_publishable_ is a public API key, NOT a bearer user JWT.
  "Accept":"application/json"
 },signal:AbortSignal.timeout(25000)});
 if(!response.ok)throw Error(`PUBLIC_PROOF_API_${response.status}`);
 const data=await response.json();
 if(!Array.isArray(data))throw Error("INVALID_PUBLIC_API_RESPONSE");
 return data;
}
const ghBase=`https://api.github.com/repos/${REPO}`;
async function github(c,method,path,body,nullable=false){
 const response=await fetch(`${ghBase}${path}`,{
  method,headers:{"Authorization":`Bearer ${c.token}`,
   "Accept":"application/vnd.github+json",
   "X-GitHub-Api-Version":"2022-11-28",
   ...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{}),
  signal:AbortSignal.timeout(30000)
 });
 if(nullable&&response.status===404)return null;
 if(!response.ok)throw Error(`GITHUB_API_${method}_${response.status}_${path.split("?")[0]}`);
 return response.json();
}
const gitRefPath=branch=>`/git/ref/heads/${branch.split("/").map(encodeURIComponent).join("/")}`;
async function ensureAuditBranch(c){
 let ref=await github(c,"GET",gitRefPath(AUDIT_BRANCH),null,true);
 if(ref)return ref.object.sha;
 const source=await github(c,"GET",gitRefPath("main"));
 try {
  await github(c,"POST","/git/refs",{ref:`refs/heads/${AUDIT_BRANCH}`,sha:source.object.sha});
 }catch(e){
  ref=await github(c,"GET",gitRefPath(AUDIT_BRANCH),null,true);
  if(!ref)throw e;
 }
 return (await github(c,"GET",gitRefPath(AUDIT_BRANCH))).object.sha;
}
async function priorState(c){
 const item=await github(c,"GET",
  `/contents/state/latest.json?ref=${encodeURIComponent(AUDIT_BRANCH)}`,null,true);
 if(!item)return null;
 assert.equal(item.encoding,"base64","UNEXPECTED_GITHUB_STATE_ENCODING");
 const s=JSON.parse(Buffer.from(item.content.replace(/\s/g,""),"base64").toString("utf8"));
 assert.equal(s.schema_version,1,"INVALID_PRIOR_STATE");
 assert.ok(Array.isArray(s.runs),"INVALID_PRIOR_RUNS");
 assert.match(s.last_manifest_sha256,HEX64,"INVALID_PRIOR_MANIFEST");
 assert.ok(typeof s.checkpoint_path==="string"&&
   /^checkpoints\\/\\d{4}\\/\\d{2}\\/\\d{2}\\/[a-zA-Z0-9_.-]+\\.json$/.test(s.checkpoint_path),
   "INVALID_PREVIOUS_CHECKPOINT_PATH");
 // An operator can still rewrite both GitHub data and its state, but we
 // refuse accidentally corrupted/mismatched state even across re-runs.
 const prior=await github(c,"GET",
   `/contents/${s.checkpoint_path}?ref=${encodeURIComponent(AUDIT_BRANCH)}`);
 assert.equal(prior.encoding,"base64","INVALID_PREVIOUS_CHECKPOINT_ENCODING");
 const checkpoint=JSON.parse(Buffer.from(prior.content.replace(/\\s/g,""),"base64").toString("utf8"));
 const {manifest_sha256:storedHash,...body}=checkpoint;
 assert.equal(storedHash,s.last_manifest_sha256,"PREVIOUS_MANIFEST_HASH_MISMATCH");
 assert.equal(sha256(JSON.stringify(body)),storedHash,"PREVIOUS_MANIFEST_TAMPERED");
 return s;
}
const baseline=JSON.parse(readFileSync(BASELINE,"utf8"));
function previousFor(run,previous){
 if(previous){
  const item=previous.runs.find(x=>x.run_id===run.run_id);
  if(item){
   assert.ok(Number.isSafeInteger(item.seq)&&item.seq>=1);
   assert.match(item.event_hash,HEX64);
   return {seq:item.seq,hash:item.event_hash,kind:"GITHUB_PREVIOUS_CHECKPOINT"};
  }
  return {seq:0,hash:ZERO,kind:"NEW_PUBLIC_RUN_GENESIS"};
 }
 const first=baseline.runs.find(x=>x.run_id===run.run_id);
 if(first)return {seq:first.head_sequence,hash:first.head_sha256,kind:"V117_EXISTING_GITHUB_ANCHOR"};
 return {seq:0,hash:ZERO,kind:"NEW_PUBLIC_RUN_GENESIS"};
}
async function verifyExistingAnchor(c,head,anchor){
 if(anchor.seq===0)return;
 const rows=await supabaseGet(c,"veto_chart_paper_public_hashes",{
  select:HEAD_FIELDS,run_id:`eq.${head.run_id}`,seq:`eq.${anchor.seq}`,limit:1});
 assert.equal(rows.length,1,"PRIOR_EXTERNAL_ANCHOR_MISSING_FROM_DATABASE");
 const previous=validateHeader(rows[0]);
 assert.equal(previous.event_hash,anchor.hash,"PRIOR_EXTERNAL_ANCHOR_REWRITTEN");
 assert.ok(head.seq>=anchor.seq,"PUBLIC_HISTORY_ROLLBACK");
}
async function collect(c,head,anchor){
 const items=[];
 let previous={seq:anchor.seq,hash:anchor.hash};
 while(previous.seq<head.seq){
  const rows=await supabaseGet(c,"veto_chart_paper_public_hashes",{
   select:HEAD_FIELDS,run_id:`eq.${head.run_id}`,
   seq:`gt.${previous.seq}`,and:`(seq.lte.${head.seq})`,
   order:"seq.asc",limit:PAGE});
  if(!rows.length)throw Error("MISSING_PUBLIC_CHAIN_EVENTS");
  previous=verifySegment(previous,rows,head);
  items.push(...rows.map(validateHeader));
  if(items.length>MAX_EVENTS_PER_RUN)throw Error("TOO_MANY_EVENTS_FOR_SINGLE_CHECKPOINT");
 }
 assert.equal(previous.seq,head.seq,"TRUNCATED_HEAD");
 assert.equal(previous.hash,head.event_hash,"HEAD_HASH_MISMATCH");
 return items;
}
async function exportAudit(c){
 const state=await priorState(c);
 const heads=(await supabaseGet(c,"veto_chart_paper_public_hash_heads",{
  select:HEAD_FIELDS,order:"run_id.asc",limit:100
 })).map(validateHeader);
 assert.ok(heads.length>0&&heads.length<=100,"NO_PUBLIC_OBSERVERS");
 assert.equal(new Set(heads.map(h=>h.run_id)).size,heads.length,"DUPLICATE_PUBLIC_RUN");
 if(state){
  for(const old of state.runs)assert.ok(heads.some(h=>h.run_id===old.run_id),"PREVIOUS_PUBLIC_RUN_SUPPRESSED");
 }
 const all=[],reports=[];
 for(const head of heads){
  const before=previousFor(head,state);
  await verifyExistingAnchor(c,head,before);
  const added=await collect(c,head,before);
  all.push(...added);
  reports.push({run_id:head.run_id,strategy:head.strategy,symbol:head.symbol,
   starting_anchor_seq:before.seq,anchor_kind:before.kind,
   seq:head.seq,event_hash:head.event_hash,execution_policy_hash:head.execution_policy_hash,
   evaluator_source_tag:head.evaluator_source_tag,
   exported_new_events:added.length});
 }
 const capturedAt=new Date().toISOString();
 const runId=process.env.GITHUB_RUN_ID??String(Date.now());
 const attempt=process.env.GITHUB_RUN_ATTEMPT??"1";
 const suffix=`${runId}-${attempt}-${capturedAt.replace(/[:.]/g,"-")}`;
 const snapshotPath=`checkpoints/${capturedAt.slice(0,4)}/${capturedAt.slice(5,7)}/${capturedAt.slice(8,10)}/${suffix}.json`;
 const bundle={schema_version:1,type:"VETO_PUBLIC_PAPER_EXTERNAL_CHECKPOINT_V118",
  captured_at_utc:capturedAt,source:"Supabase RLS-restricted public hash mirror",
  external_destination:"GitHub audit/veto-paper-checkpoints",
  previous_manifest_sha256:state?.last_manifest_sha256??null,
  eligible_for_real_trading:false,external_immutable_archive_verified:false,
  limitations:["GitHub commits may be rewritten by repository administrators.",
   "Hash headers only; raw event payloads remain in Supabase.",
   "Initial legacy events before V117 are not independently archived.",
   "This proves link continuity against preceding checkpoints, not actual profitability."],
  runs:reports,events:all,event_set_sha256:sha256(JSON.stringify(all))};
 const manifestSha256=sha256(JSON.stringify(bundle));
 const nextState={schema_version:1,checkpoint_path:snapshotPath,
  recorded_at_utc:capturedAt,last_manifest_sha256:manifestSha256,
  runs:reports.map(({run_id,strategy,symbol,seq,event_hash})=>({run_id,strategy,symbol,seq,event_hash}))};
 return {bundle:{...bundle,manifest_sha256:manifestSha256},nextState,snapshotPath};
}
async function commitCheckpoint(c,created){
 const baseSha=await ensureAuditBranch(c);
 const current=await priorState(c);
 assert.equal(current?.last_manifest_sha256??null,created.bundle.previous_manifest_sha256,
  "AUDIT_BRANCH_CHANGED_DURING_EXPORT");
 const old=await github(c,"GET",`/git/commits/${baseSha}`);
 const t=await github(c,"POST","/git/trees",{
  base_tree:old.tree.sha,
  tree:[
   {path:created.snapshotPath,mode:"100644",type:"blob",
    content:JSON.stringify(created.bundle,null,2)+"\n"},
   {path:"state/latest.json",mode:"100644",type:"blob",
    content:JSON.stringify(created.nextState,null,2)+"\n"}
  ]});
 const commit=await github(c,"POST","/git/commits",{
  message:`chore(paper-proof): public SHA-256 checkpoint ${created.nextState.recorded_at_utc}`,
  tree:t.sha,parents:[baseSha]});
 await github(c,"PATCH",gitRefPath(AUDIT_BRANCH),{sha:commit.sha,force:false});
 return commit.sha;
}
export async function runCheckpoint(){
 const c=config();
 const created=await exportAudit(c);
 const commit=await commitCheckpoint(c,created);
 console.log(JSON.stringify({status:"EXTERNAL_CHECKPOINT_COMMITTED",
  sha:commit,path:created.snapshotPath,runs:created.bundle.runs.length,
  new_public_event_hashes:created.bundle.events.length,
  manifest_sha256:created.bundle.manifest_sha256,
  independent_immutable_archive:false}));
 return created;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 await runCheckpoint();
}
