import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const src=path=>readFileSync(new URL("../"+path, import.meta.url),"utf8");

test("Ask VETO server history auth is dynamically imported only after explicit recorded-history question",()=>{
 const s=src("src/components/charts/veto-charts-context-panel.tsx");
 assert.doesNotMatch(s,/^import \{ supabase \} from ["']@\/lib\/supabase["']/m);
 const guard=s.indexOf('if (!isRecordedChartHistoryQuestion(q))');
 const dynamic=s.indexOf('import("@/lib/veto-charts-identity")');
 assert.ok(guard>0 && dynamic>guard,"Authenticated SDK must not be requested for ordinary Ask VETO");
 assert.doesNotMatch(s,/^import .*from ["']@\/lib\/veto-charts-identity["']/m);
 assert.doesNotMatch(s,/import\("@\/lib\/supabase"\)/);
 assert.match(s,/Promise\.race\(\[\s*import\("@\/lib\/veto-charts-identity"\), canceled,\s*\]\)/);
 assert.match(s,/if \(controller\.signal\.aborted\) return;\s*const client = vetoChartsSupabase\(\);\s*if \(!client\) return;/);
 assert.match(s,/const before = await Promise\.race\(\[client\.auth\.getUser\(\), canceled\]\);\s*if \(before\.error \|\| !before\.data\.user \|\| before\.data\.user\.id!==copilotOwnerKey \|\| controller\.signal\.aborted\) return;\s*const session = await Promise\.race\(\[client\.auth\.getSession\(\), canceled\]\)/);
 assert.match(s,/if \(controller\.signal\.aborted \|\| session\.error \|\|\s*session\.data\.session\?\.user\.id !== before\.data\.user\.id\) return;/);
 assert.match(s,/const after = await Promise\.race\(\[client\.auth\.getUser\(\), canceled\]\);\s*if \(controller\.signal\.aborted \|\| after\.error \|\|\s*after\.data\.user\?\.id !== before\.data\.user\.id\) return;/);
 assert.match(s,/if \(replayGuard\) \{[\s\S]*?return;\s*\}/);
 assert.match(s,/client\.auth\.onAuthStateChange[\s\S]*?pendingArchiveControllers\.current\.clear\(\)[\s\S]*?pendingController\.abort\(\)[\s\S]*?setTurns\(old => old\.filter\(turn => !turn\.archive\)\)/);
 assert.match(s,/controller\.abort\(\)/);
 assert.match(s,/15_000/);
 assert.match(s,/activeContextKeyRef\.current !== key/);
});

test("Prospective server memory loads with its optional workspace, never impersonates local archive",()=>{
 const s=src("src/components/charts/veto-charts-context-panel.tsx");
 assert.match(s,/lazy\(\(\) =>\s*import\("\.\/veto-charts-prospective-memory"\)/);
 assert.match(s,/space === "memory"/);
 assert.match(s,/<VetoChartsProspectiveMemory context=\{context\} ru=\{ru\}/);
 const memory=src("src/components/charts/veto-charts-prospective-memory.tsx");
 assert.match(memory,/import \{ vetoChartsSupabase \} from "@\/lib\/veto-charts-identity"/);
 assert.doesNotMatch(memory,/import \{ supabase \} from "@\/lib\/supabase"/);
 assert.match(s,/\{space === "memory" && \([\s\S]*?\{!context\.replaying&&<Suspense[\s\S]*?<VetoChartsProspectiveMemory context=\{context\} ru=\{ru\}/);
 assert.match(memory,/const client = vetoChartsSupabase\(\);\s*const before = await client\?\.auth\.getUser\(\);\s*const verifiedOwner = before\?\.data\.user\?\.id;\s*if\(signal\?\.aborted\|\|request!==revision\.current\)return;\s*const session = await client\?\.auth\.getSession\(\)/);
 assert.match(memory,/session\?\.data\.session\?\.user\.id !== verifiedOwner \|\|\s*\(ownerId !== undefined && verifiedOwner !== ownerId\)/);
 assert.match(memory,/if\(signal\?\.aborted\|\|request!==revision\.current\)return;\s*observedOwner\.current=verifiedOwner;\s*const response = await fetch\("\/api\/charts-memory"/);
 assert.match(memory,/const after = await client\?\.auth\.getUser\(\);\s*if \(signal\?\.aborted\|\|request!==revision\.current\) return;\s*if \(after\?\.error \|\| after\?\.data\.user\?\.id !== verifiedOwner\)/);
 assert.match(memory,/isSupportedProspectiveCaptureSymbol\(context\.symbol\)/);
 assert.match(memory,/Bearer \$\{token\}/);
});

test("private memory does not begin session lookup after an auth-stage cancellation or revision change",async()=>{
 const memory=src("src/components/charts/veto-charts-prospective-memory.tsx");
 const start=memory.indexOf("      const client = vetoChartsSupabase();");
 const end=memory.indexOf("      const token = session?.data.session?.access_token;",start);
 assert.ok(start>=0 && end>start);
 const body=memory.slice(start,end);
 const run=new Function("vetoChartsSupabase","signal","request","revision","return (async()=>{"+body+"})()");
 for(const mode of ["current","aborted","retired"]){
   let calls=0;
   const signal={aborted:false},revision={current:1};
   const client={auth:{getUser:async()=>{
     if(mode==="aborted")signal.aborted=true;
     if(mode==="retired")revision.current++;
     return {data:{user:{id:"A"}}};
   },getSession:async()=>{calls++;return {data:{session:null}};}}};
   await run(()=>client,signal,1,revision);
   assert.equal(calls,mode==="current"?1:0);
 }
});

test("Main real chart and always-active closed-candle Watch still exist",()=>{
 const s=src("src/components/charts/veto-charts-experience.tsx");
 const panel=src("src/components/charts/veto-charts-context-panel.tsx");
 assert.match(s,/fetchCandles\(symbol, interval, 240, requestController\.signal\)/);
 assert.match(s,/isChartSourceFetchRecent\(current\.fetchedAt, clock\)/);
 assert.match(panel,/import \{ VetoChartsScenarioWatch, type WatchPrefill \}/);
 assert.match(panel,/hidden=\{space !== "charts" \|\| tab !== "scenarios"\}/);
});
