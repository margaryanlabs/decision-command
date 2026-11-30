import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = p => readFileSync(new URL("../"+p, import.meta.url), "utf8");
test("PCC journal reuses owner-bound existing server memory without chart write context", () => {
 const account=read("src/components/charts/veto-charts-account.tsx");
 const memory=read("src/components/charts/veto-charts-prospective-memory.tsx");
 assert.match(account, /data-pcc-private-memory>[\s\S]*?<VetoChartsProspectiveMemory ownerId=\{member.user.id\} ru=\{ru\}\/>[\s\S]*?<VetoChartsPaperJournal/);
 assert.match(memory, /const readOnly = context === undefined/);
 assert.match(memory, /if \(!context \|\| !captureSupported/);
 assert.match(memory, /if \(readOnly \|\| !writeEnabled/);
 assert.match(memory, /ownerId !== undefined && verifiedOwner !== ownerId/);
 assert.match(memory, /after\?\.data.user\?\.id !== verifiedOwner/);
 assert.match(memory, /fetch\("\/api\/charts-memory"/);
 assert.match(memory, /\{!readOnly && <button type="button" disabled=\{!writeEnabled/);
});

test("memory mutations are bound to a verified owner and cannot unlock a successor session",()=>{
 const memory=read("src/components/charts/veto-charts-prospective-memory.tsx");
 assert.match(memory,/const mutationCurrent=\(epoch:number,owner:string\)=>mutationEpoch.current===epoch&&observedOwner.current===owner/);
 assert.match(memory,/mutationEpoch.current\+\+;mutationLock.current=false/);
 assert.match(memory,/before.data.user\?\.id!==owner/);
 assert.match(memory,/session.data.session\?\.user.id!==owner/);
 assert.match(memory,/after\?\.data.user\?\.id===owner/);
 for(const [name,end] of [["capture","  async function assess("],["assess","  if (readOnly && onOpenJournal)"]]){
  const start=memory.indexOf("  async function "+name+"(");
  const body=memory.slice(start,memory.indexOf(end,start));
  assert.match(body,/if\(!owner\|\|mutationLock.current\|\|state!=="ready"\)return/);
  assert.match(body,/mutationLock.current=true;[\s\S]*?await mutationToken\(epoch,owner\)/);
  assert.match(body,/if\(!mutationCurrent\(epoch,owner\)\)return/);
  assert.match(body,/method: "POST", cache:"no-store", signal:AbortSignal.timeout\(12000\)/);
  assert.match(body,/if\(!await mutationVerified\(epoch,owner\)\)/);
  assert.match(body,/if\(mutationCurrent\(epoch,owner\)\)\{mutationLock.current=false;setBusy\(false\);\}/);
 }
});
test("renewal changes are single-flight and cannot refresh a different owner",()=>{
 const dash=read("src/components/charts/veto-charts-billing-dashboard.tsx");
 const body=dash.slice(dash.indexOf("async function changeRenewal("));
 assert.match(body,/if\(busy\|\|renewalLock.current\|\|!m\|\|telegram\)return/);
 assert.match(body,/renewalLock.current=true;[\s\S]*?await client.auth.getUser\(\)/);
 assert.match(body,/const after=await client.auth.getUser\(\);[\s\S]*?if\(after.error\|\|after.data.user\?\.id!==userId\)\{setSnapshot\(null\)/);
 assert.match(body,/if\(current\(\)\)\{renewalLock.current=false;setBusy\(false\);\}/);
});
