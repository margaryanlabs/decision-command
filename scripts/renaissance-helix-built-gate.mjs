import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import {createServer} from "node:net";
import {existsSync,mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222";
const authOrigin="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const git=args=>{const r=spawnSync("git",args,{cwd:root,encoding:"utf8"});if(r.status!==0)throw Error("GIT_CHECK_FAILED");return r.stdout.trim();};
function exact(sha){if(!/^[a-f0-9]{40}$/.test(sha??""))throw Error("EXACT_SHA_REQUIRED");if(git(["rev-parse","HEAD"])!==sha||git(["status","--porcelain","--untracked-files=normal"]))throw Error("EXACT_CLEAN_CHECKOUT_REQUIRED");}
const output=mkdtempSync(join(tmpdir(),"veto-helix-built-"));
const result={sha:process.argv[2]??null,status:"BLOCKED",scope:"built application HTTP; synthetic data and mocked Auth transport only",stages:[]};
async function port(){const s=createServer();s.listen(0,"127.0.0.1");await once(s,"listening");const p=s.address().port;await new Promise((r,j)=>s.close(e=>e?j(e):r()));return p;}
async function stop(child){if(child.exitCode!==null||child.signalCode!==null)return;const done=once(child,"exit");child.kill("SIGTERM");let timer;try{await Promise.race([done,new Promise(r=>{timer=setTimeout(()=>{child.kill("SIGKILL");r();},3000);})]);await done;}finally{clearTimeout(timer);}}
async function serve(mode,check,extra){
 const p=await port(),base="http://127.0.0.1:"+p+"/api/veto-helix-research";
 const env=Object.fromEntries(["PATH","HOME","TMPDIR","TEMP","TMP","SYSTEMROOT","LANG"].filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
 Object.assign(env,{NODE_ENV:mode,HOST:"127.0.0.1",PORT:String(p),NITRO_HOST:"127.0.0.1",NITRO_PORT:String(p),...extra});
 const child=spawn(process.execPath,["--experimental-strip-types","--import",join(output,"auth-fixture.mjs"),join(root,".output/server/index.mjs")],{cwd:root,env,stdio:["ignore","ignore","ignore"]});
 let error=null;child.on("error",e=>{error=e;});
 const read=(query="",token="",method="GET")=>fetch(base+query,{method,headers:token?{Authorization:"Bearer "+token}:{},redirect:"error",signal:AbortSignal.timeout(2000)});
 try{
  let ready=false;for(let i=0;i<60;i++){if(error||child.exitCode!==null||child.signalCode!==null)throw Error("BUILT_SERVER_EXITED");try{const r=await read();const status=r.status;await r.body?.cancel();if(status===(mode==="production"?404:401)){ready=true;break;}}catch{}await sleep(250);}
  if(!ready)throw Error("BUILT_ROUTE_NOT_READY_"+mode);
  await check(read);
 }finally{if(!error)await stop(child);}
}
async function main(){
 try{
  exact(result.sha);
  if(!existsSync(join(root,".output/server/index.mjs")))throw Error("BUILT_APPLICATION_MISSING");
  for(const file of [".env",".env.local",".env.production",".env.production.local",".env.test",".env.test.local"])if(existsSync(join(root,file)))throw Error("QA_ENV_FILE_PRESENT");
  const {openHelixResearchRuntime}=await import("../src/domain/veto-helix-research-runtime.mjs");
  const {helixDatasetDigest}=await import("../src/domain/veto-helix-dataset-admission.mjs");
  const {planHelixSensitivity}=await import("../src/domain/veto-helix-sensitivity.mjs");
  const step=86400000,start=Date.UTC(2022,0,1),at=i=>start+i*step;
  const manifest={datasetId:"fixture",revision:"1",sourceReceiptId:"source-fixture",rightsReceiptId:"rights-fixture",symbol:"BTC",venue:"BINANCE_USDM",sourceId:"Binance/klines",datasetKind:"SYNTHETIC",researchRightsDeclared:true,start,end:at(500),intervalMs:step,acquiredAt:at(501)};
  const rows=Array.from({length:500},(_,i)=>({openTime:at(i),closeTime:at(i+1)-1,publishedAt:at(i+1),open:100+i,high:102+i,low:99+i,close:101+i,volume:10}));
  const planInput={datasetStart:start,datasetEnd:at(500),asOf:at(501),intervalMs:step,trainBars:201,validationBars:30,testBars:30,holdoutBars:60,horizonBars:5,embargoBars:5,strideBars:30};
  const config={lookbacks:[1,2],holdings:[1,2],initialUsd:1000,exposurePct:25,scenarios:[{feeBps:1,slippageBps:1,fundingStressBpsPerBar:0},{feeBps:100,slippageBps:100,fundingStressBpsPerBar:100}]};
  const expectedDatasetSha256=helixDatasetDigest(manifest,rows),expectedPlanSha256=planHelixSensitivity(manifest,rows,expectedDatasetSha256,planInput,config).planSha256;
  const q={operation:"SYNTHETIC_SENSITIVITY",manifest,rows,expectedDatasetSha256,planInput,config,expectedPlanSha256},path=join(output,"fixture.sqlite");
  const runtime=openHelixResearchRuntime(path);let digest;
  try{assert.equal(runtime.create(A,"a",q,"a").status,"RECORDED");assert.equal(runtime.create(A,"queued",q,"q").status,"RECORDED");assert.equal(runtime.create(B,"secret",q,"s").status,"RECORDED");const j=runtime.dispatch(A,"a");assert.equal(j.status,"DISPATCHED");const x=await j.result;assert.equal(x.record.state.status,"COMPLETED");digest=x.record.state.lastReceiptSha256;}finally{assert.equal((await runtime.shutdown({mode:"CANCEL"})).status,"CLOSED");}
  result.stages.push("SYNTHETIC_FIXTURE_PASS");
  writeFileSync(join(output,"auth-fixture.mjs"),`globalThis.fetch=async(input,init)=>{const url=typeof input==="string"?input:input instanceof URL?input.href:input.url;if(url!==${JSON.stringify(authOrigin+"/auth/v1/user")})throw Error("QA_EXTERNAL_FETCH_BLOCKED");const token=new Headers(init?.headers).get("authorization");if(token==="Bearer a")return Response.json({id:${JSON.stringify(A)}});if(token==="Bearer b")return Response.json({id:${JSON.stringify(B)}});return new Response(null,{status:401});};\n`);
  const env={VETO_HELIX_RESEARCH_HOST_MODE:"LOCAL_QA",VETO_HELIX_RESEARCH_READ_ENABLED:"true",VETO_HELIX_RESEARCH_READ_OWNERS:A,VETO_HELIX_RESEARCH_QA_DB:path,VETO_CHARTS_SUPABASE_URL:authOrigin,VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_testfixture123"};
  await serve("production",async read=>{const r=await read("","a");assert.equal(r.status,404);},env);result.stages.push("PRODUCTION_DENIAL_PASS");
  await serve("test",async read=>{assert.equal((await read("?owner="+B,"a")).status,400);assert.equal((await read("","b")).status,403);assert.equal((await read("","bad")).status,401);const r=await read("?limit=1","a");assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"private, no-store");const {page}=await r.json();assert.equal(page.ownerId,A);assert.deepEqual(page.items.map(x=>x.jobId),["a"]);assert.equal(page.items[0].result.receiptSha256,digest);assert.equal(page.nextCursor,"a");assert.equal(page.liveAuthorized,false);const next=await (await read("?after=a","a")).json();assert.deepEqual(next.page.items.map(x=>x.jobId),["queued"]);assert.equal(next.page.items[0].jobStatus,"QUEUED");},env);result.stages.push("BUILT_QA_ROUTE_PASS");
  exact(result.sha);result.status="PASS";
 }catch(e){result.error=String(e.message??e);process.exitCode=1;}
 finally{rmSync(output,{recursive:true,force:true});console.log(JSON.stringify(result));}
}
await main();
