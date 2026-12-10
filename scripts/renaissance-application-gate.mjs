import {spawnSync} from "node:child_process";
import {existsSync,mkdtempSync,readFileSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const matrix=[[1440,960],[390,844],[820,900]];
export function validatePrimaryCanvasReceipt(rows){
 if(!Array.isArray(rows)||rows.length!==matrix.length)return false;
 return matrix.every(([width,height])=>rows.filter(r=>r&&r.width===width&&r.height===height&&r.name==="Renaissance primary Canvas X-Ray and A-B"&&r.status==="PASS"&&r.source==="synthetic OHLCV").length===1);
}
const git=(args)=>{
 const p=spawnSync("git",args,{cwd:root,encoding:"utf8"});
 if(p.error||p.status!==0)throw Error("Git check failed: "+args.join(" "));
 return p.stdout.trim();
};
function requireExactCheckout(sha){
 if(!/^[0-9a-f]{40}$/.test(sha??""))throw Error("An exact 40-character commit SHA is required");
 if(git(["rev-parse","HEAD"])!==sha)throw Error("Unexpected checkout SHA");
 if(git(["status","--porcelain","--untracked-files=normal"]))throw Error("QA requires a clean checkout");
}
function main(){
 const sha=process.argv[2],mode=process.argv[3]??"full";
 const output=mkdtempSync(join(tmpdir(),"veto-renaissance-qa-"));
 const result={sha,mode,status:"BLOCKED",stages:[],physicalDevice:false,scope:"frontend fixture QA; not production or full acceptance"};
 try{
  if(process.argv.length>4||!["full","browser-only"].includes(mode))throw Error("Usage: node scripts/renaissance-application-gate.mjs SHA [full|browser-only]");
  requireExactCheckout(sha);
  for(const dir of [root,join(root,"review/charts")])for(const file of [".env",".env.local",".env.production",".env.production.local"])if(existsSync(join(dir,file)))throw Error("Remove local runtime environment files from the isolated QA checkout first");
  // No inherited provider, exchange, merchant, database, or deployment credentials.
  const env=Object.fromEntries(["PATH","HOME","USERPROFILE","SYSTEMROOT","COMSPEC","TMP","TEMP","TMPDIR","LANG","LC_ALL","CI","PLAYWRIGHT_BROWSERS_PATH","VETO_BROWSER_EXECUTABLE"].filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
  Object.assign(env,{VITE_VETO_COPILOT_REVIEW:"true",VITE_VETO_CHARTS_PRODUCT_SITE:"true",VITE_VETO_SYNAPSE_OPERATOR_UI:"true",VITE_VETO_CHARTS_SUPABASE_URL:"https://zomtqhwbkzvgbaxfzxvs.supabase.co",VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_local_qa_fixture",VETO_RENAISSANCE_PRIMARY_CANVAS_ONLY:"1",VETO_RENAISSANCE_QA_OUTPUT:output});
  const run=(name,args)=>{
   const started=Date.now();
   const p=spawnSync(process.execPath,args,{cwd:root,env,stdio:"inherit",timeout:600000});
   result.stages.push({name,status:!p.error&&p.status===0?"PASS":"FAIL",exitCode:p.status,durationMs:Date.now()-started});
   if(p.error||p.status!==0)throw Error(name+" failed: "+(p.error?.message??p.signal??p.status));
   requireExactCheckout(sha);
  };
  if(mode==="full")run("chart forensic unit and integration",["scripts/renaissance-chart-forensics-gate.mjs",sha]);
  for(const file of ["node_modules/typescript/bin/tsc","node_modules/vite/bin/vite.js","node_modules/playwright/package.json"])if(!existsSync(join(root,file)))throw Error("Missing locked dependencies: run npm ci in the isolated checkout first");
  if(mode==="full"){
   run("route registry",["scripts/generate-route-tree.mjs"]);
   run("application TypeScript",["node_modules/typescript/bin/tsc","--noEmit","--pretty","false"]);
   run("charts TypeScript",["node_modules/typescript/bin/tsc","--noEmit","--pretty","false","-p","tsconfig.charts-v10.json"]);
   run("native comparison TypeScript",["node_modules/typescript/bin/tsc","--noEmit","--pretty","false","-p","review/charts/tsconfig.engine-comparison.json"]);
  }
  run("review bundle",["node_modules/vite/bin/vite.js","build","--config","review/charts/vite.config.ts"]);
  run("primary Canvas Chromium",["tests/veto-chart-workstation-browser.mjs"]);
  const rows=JSON.parse(readFileSync(join(output,"workstation-browser.json"),"utf8"));
  if(!validatePrimaryCanvasReceipt(rows))throw Error("Missing, incomplete, duplicate or failed primary Canvas browser matrix");
  result.browser=rows;
  if(mode==="full")run("application bundle",["node_modules/vite/bin/vite.js","build"]);
  requireExactCheckout(sha);
  result.status="PASS";
 }catch(error){result.error=String(error.message??error);process.exitCode=1;console.error("APPLICATION QA BLOCKED: "+result.error);}
 finally{const receipt=join(output,"application-qa.json");writeFileSync(receipt,JSON.stringify(result,null,2)+"\n");console.log("APPLICATION QA "+result.status+" — "+receipt);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main();
