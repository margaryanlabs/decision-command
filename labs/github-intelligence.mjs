import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {missionProject} from "./mission.mjs";
const API="https://api.github.com/repos/margaryanlabs/decision-command";
function normalizePR(row,pr,runs){
 if(pr.number!==row.pr||pr.head?.repo?.full_name!=="margaryanlabs/decision-command"||typeof pr.head?.ref!=="string"||! /^[a-f0-9]{40}$/.test(pr.head?.sha||"")||!["open","closed"].includes(pr.state)||typeof pr.draft!=="boolean"||!Number.isFinite(Date.parse(pr.updated_at)))throw Error("PR_INVALID");
 const exact=(Array.isArray(runs?.workflow_runs)?runs.workflow_runs:[]).filter(r=>r.head_sha===pr.head.sha&&Number.isSafeInteger(r.id)&&r.id>0&&Number.isFinite(Date.parse(r.updated_at))&&typeof r.status==="string").sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at)||b.id-a.id)[0];
 return {...row,branch:pr.head.ref,sha:pr.head.sha,updatedAt:pr.updated_at,draft:pr.draft,state:pr.state,mergedAt:pr.merged_at??null,ci:exact?{runId:exact.id,headSha:exact.head_sha,status:exact.status,conclusion:exact.conclusion??null,updatedAt:exact.updated_at}:null};
}
function normalizeBranch(row,branch){
 if(branch.name!==row.branch||! /^[a-f0-9]{40}$/.test(branch.commit?.sha||"")||!Number.isFinite(Date.parse(branch.commit?.commit?.committer?.date)))throw Error("BRANCH_INVALID");
 return {...row,sha:branch.commit.sha,updatedAt:branch.commit.commit.committer.date,ci:null};
}
async function get(path,token,fetcher){
 const r=await fetcher(API+path,{method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000),headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","User-Agent":"veto-labs-readonly","X-GitHub-Api-Version":"2022-11-28"}});
 if(!r.ok||!r.body)throw Error("GITHUB_READ_FAILED");
 const reader=r.body.getReader();let chunks=[],size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error("GITHUB_RESPONSE_LIMIT")}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
export async function collectMission(input,{token,fetcher=fetch,clock=Date.now}={}){
 missionProject(input);
 if(typeof token!=="string"||token.length<20||token.length>512||/\s/.test(token))throw Error("GITHUB_READ_TOKEN_REQUIRED");
 if(input.entries.length>30)throw Error("GITHUB_SCOPE_LIMIT");
 const entries=[];
 for(const row of input.entries){
   if(row.pr!==null){const pr=await get("/pulls/"+row.pr,token,fetcher);
     // Validate identity before using SHA in a request.
     const first=normalizePR(row,pr,{});
     const runs=await get("/actions/runs?head_sha="+first.sha+"&per_page=20",token,fetcher);
     entries.push(normalizePR(row,pr,runs));
   }else{
     if(row.branch!=="research/advanced-intelligence-adv001-20261201")throw Error("BRANCH_SCOPE_DENIED");
     entries.push(normalizeBranch(row,await get("/branches/"+encodeURIComponent(row.branch),token,fetcher)));
   }
 }
 const result={...input,entries,observedAt:new Date(clock()).toISOString(),observationPrecision:"collector-clock",scope:"Selected GitHub references and first 20 CI runs per SHA; non-atomic read-only snapshot; no Render data",releaseAuthority:false};
 missionProject(result);return result;
}
export {normalizePR,normalizeBranch};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const seed=JSON.parse(readFileSync(new URL("./recovery/mission-snapshot.json",import.meta.url),"utf8"));const snapshot=await collectMission(seed,{token:process.env.LABS_GITHUB_READ_TOKEN});process.stdout.write(JSON.stringify(snapshot,null,2)+"\n")}
 catch{console.error("LABS_GITHUB_COLLECTION_FAILED; snapshot not replaced");process.exitCode=1}
}
