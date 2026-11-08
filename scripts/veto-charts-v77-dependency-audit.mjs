/**
 * Read-only, non-blocking security audit of PRODUCTION dependency tree.
 * The standard npm install warning includes devDependencies; distinguish the
 * real public VETO Charts runtime exposure before proposing risky upgrades.
 * This intentionally does not auto-run npm audit fix --force.
 */
import {spawnSync} from "node:child_process";

const executable=process.platform==="win32"?"npm.cmd":"npm";
const proc=spawnSync(executable,["audit","--omit=dev","--json"],{
  encoding:"utf8",timeout:40_000,maxBuffer:10_000_000,
});
let audit=null;
try{audit=JSON.parse(proc.stdout||"");}catch{/* npm registry may be offline */}
if(!audit||typeof audit!=="object"||!audit.vulnerabilities){
  console.log("[VETO Charts dependency audit] UNAVAILABLE: npm registry query did not complete.");
  process.exit(0);
}
const levels=audit.metadata?.vulnerabilities??{};
console.log("[VETO Charts production dependencies] "+JSON.stringify({
  info:levels.info??0,low:levels.low??0,moderate:levels.moderate??0,
  high:levels.high??0,critical:levels.critical??0,
}));
for(const [name,v] of Object.entries(audit.vulnerabilities)){
  if(!v||typeof v!=="object")continue;
  const advisories=Array.isArray(v.via)?v.via:[];
  const refs=advisories
    .filter(x=>x&&typeof x==="object"&&typeof x.url==="string")
    .map(x=>x.url).slice(0,3);
  console.log("[VETO Charts audit finding] "+JSON.stringify({
    name,severity:v.severity,isDirect:v.isDirect,
    installed:v.range,fixAvailable:v.fixAvailable,
    refs,
  }));
}
