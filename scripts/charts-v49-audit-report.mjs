import { spawnSync } from "node:child_process";

// Read-only audit. An advisory warning never silently upgrades or changes
// the lockfile: inspect the dependency tree and test upgrades separately.
const result = spawnSync("npm", ["audit", "--json", "--audit-level=moderate"], {
  encoding:"utf8", timeout:25_000, maxBuffer:8_000_000,
});
if (result.error) {
  console.log("@@V49_SECURITY_AUDIT",JSON.stringify({
    status:"UNAVAILABLE", reason:result.error.message.slice(0,250),
  }));
  process.exit(0);
}
try {
  const report=JSON.parse(result.stdout);
  const vulnerabilities=Object.entries(report.vulnerabilities ?? {})
    .map(([name,data])=>({
      name,severity:data.severity,
      direct:Boolean(data.isDirect),
      via:(Array.isArray(data.via)?data.via:[]).map(item=>
        typeof item==="string"?item:item.name+"@"+(item.range??"")),
      fixAvailable:data.fixAvailable,
    }));
  console.log("@@V49_SECURITY_AUDIT",JSON.stringify({
    status:"INSPECTED",summary:report.metadata?.vulnerabilities??null,
    vulnerabilities,
    note:"This is an advisory snapshot, not a security certification or an automatic fix.",
  }));
} catch(e) {
  console.log("@@V49_SECURITY_AUDIT",JSON.stringify({
    status:"UNAVAILABLE",reason:String(e).slice(0,280),
    exitCode:result.status,
  }));
}

const production = spawnSync("npm", [
  "audit", "--json", "--omit=dev", "--audit-level=moderate",
], {encoding:"utf8", timeout:25_000, maxBuffer:8_000_000});
try {
  const summary=JSON.parse(production.stdout).metadata?.vulnerabilities;
  console.log("@@V49_PRODUCTION_AUDIT",JSON.stringify({
    status:summary?"INSPECTED":"UNAVAILABLE",
    summary:summary??null,
    note:"Production-only dependency advisory snapshot. Not a penetration test.",
  }));
} catch {
  console.log("@@V49_PRODUCTION_AUDIT",JSON.stringify({
    status:"UNAVAILABLE",
    reason:production.error?.message?.slice(0,150)??"audit JSON absent",
  }));
}
