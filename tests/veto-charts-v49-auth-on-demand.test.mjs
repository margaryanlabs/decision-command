import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const src=path=>readFileSync(new URL("../"+path, import.meta.url),"utf8");

test("Ask VETO server history auth is dynamically imported only after explicit recorded-history question",()=>{
 const s=src("src/components/charts/veto-charts-context-panel.tsx");
 assert.doesNotMatch(s,/^import \{ supabase \} from ["']@\/lib\/supabase["']/m);
 const guard=s.indexOf('if (!isRecordedChartHistoryQuestion(q))');
 const dynamic=s.indexOf('import("@/lib/supabase")');
 assert.ok(guard>0 && dynamic>guard,"Authenticated SDK must not be requested for ordinary Ask VETO");
 assert.match(s,/Promise\.race\(\[\s*import\("@\/lib\/supabase"\), canceled,\s*\]\)/);
 assert.match(s,/if \(controller\.signal\.aborted\) return;\s*const session = await Promise\.race\(\[supabase\?\.auth\.getSession\(\), canceled\]\)/);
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
 assert.match(memory,/import \{ vetoChartsSupabase \} from "@\\/lib\\/veto-charts-identity"/);
 assert.doesNotMatch(memory,/import \{ supabase \} from "@\\/lib\\/supabase"/);
 assert.match(memory,/vetoChartsSupabase\\(\\)\\?\\.auth\\.getSession\\(\\)/);
 assert.match(memory,/isSupportedProspectiveCaptureSymbol\(context\.symbol\)/);
 assert.match(memory,/Bearer \$\{token\}/);
});

test("Main real chart and always-active closed-candle Watch still exist",()=>{
 const s=src("src/components/charts/veto-charts-experience.tsx");
 const panel=src("src/components/charts/veto-charts-context-panel.tsx");
 assert.match(s,/fetchCandles\(symbol, interval, 240, requestController\.signal\)/);
 assert.match(s,/isChartSourceFetchRecent\(current\.fetchedAt, clock\)/);
 assert.match(panel,/import \{ VetoChartsScenarioWatch, type WatchPrefill \}/);
 assert.match(panel,/hidden=\{space !== "charts" \|\| tab !== "scenarios"\}/);
});
