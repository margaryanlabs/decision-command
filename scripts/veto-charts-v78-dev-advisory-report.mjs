/**
 * VETO Charts V78 dependency review: development-only advisory details.
 *
 * npm install emits 7 moderate warnings, while npm audit --omit=dev reported
 * no production advisory. Review exactly which transitive build/test packages
 * are affected before changing package-lock; NEVER use audit fix --force.
 */
import {spawnSync} from "node:child_process";
const npm=process.platform==="win32"?"npm.cmd":"npm";
const p=spawnSync(npm,["audit","--json"],{
  encoding:"utf8",timeout:45_000,maxBuffer:10_000_000,
});
let audit;
try{audit=JSON.parse(p.stdout||"");}catch{
  console.log("[V78 full dependency audit] UNAVAILABLE: npm registry query failed");
  process.exit(0);
}
const levels=audit?.metadata?.vulnerabilities;
if(!levels){
  console.log("[V78 full dependency audit] UNAVAILABLE: advisory data missing");
  process.exit(0);
}
console.log("[V78 full dependency audit] "+JSON.stringify(levels));
const entries=Object.entries(audit?.vulnerabilities??{});
for(const [name,value] of entries){
  if(!value||typeof value!=="object")continue;
  const advisories=Array.isArray(value.via)?value.via:[];
  console.log("[V78 advisory] "+JSON.stringify({
    package:name,
    severity:value.severity,
    direct:!!value.isDirect,
    affectedRange:value.range,
    fix:value.fixAvailable,
    via:advisories.map(item=>typeof item==="string"?item:{
      title:item.title,range:item.range,url:item.url,
    }),
  }));
}
