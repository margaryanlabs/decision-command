// Fail-closed preflight for the mandatory workstation browser suite.
// Use the locked Playwright version and OS-provided libraries; no new npm dependency.
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {browserLibraryRepair} from "./charts-browser-host-policy.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
function run(command,args,timeout) {
  const result=spawnSync(command,args,{cwd:root,encoding:"utf8",timeout,maxBuffer:2_000_000,
    env:{...process.env,CI:"1",PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD:"0"}});
  const output=[result.stdout,result.stderr,result.error?.message].filter(Boolean).join("\n");
  return {ok:result.status===0,output};
}
function requireSuccess(stage,result){
  if(!result.ok)throw Error(stage+"\n"+result.output.slice(-5000));
}
requireSuccess("CHROMIUM_INSTALL_FAILED",run(process.execPath,["node_modules/playwright/cli.js","install","chromium","--only-shell"],160000));
const launchCode='import {chromium} from "playwright"; const browser=await chromium.launch({headless:true,executablePath:process.env.VETO_BROWSER_EXECUTABLE||undefined,timeout:20000}); try {const page=await browser.newPage(); await page.setContent("<title>VETO QA</title>"); if(await page.title()!=="VETO QA")throw Error("smoke title mismatch"); console.log("Chromium "+browser.version());} finally {await browser.close();}';
const launch=()=>run(process.execPath,["--input-type=module","-e",launchCode],35000);
let check=launch();
if(!check.ok){
  let osRelease="";
  try{osRelease=readFileSync("/etc/os-release","utf8");}catch{/* unknown host: no repair */}
  const repair=browserLibraryRepair({platform:process.platform,vercel:process.env.VERCEL,osRelease,diagnostic:check.output,uid:process.getuid?.()});
  if(repair){
    console.log("@@CHARTS_BROWSER_HOST_REPAIR AL2023 system packages");
    requireSuccess("CHROMIUM_SYSTEM_LIBRARY_REPAIR_FAILED",run(repair.command,repair.args,120000));
    check=launch();
  }
}
requireSuccess("CHROMIUM_HOST_PREFLIGHT_FAILED",check);
console.log("@@CHARTS_BROWSER_HOST_PREFLIGHT PASS "+check.output.trim());
