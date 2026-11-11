import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("V131 Nitro SSR release smoke executes strictly local, read-only routes",()=>{
 const src=read("scripts/veto-charts-v131-local-ssr-smoke.mjs");
 const pkg=JSON.parse(read("package.json"));
 assert.match(pkg.scripts["build:charts-v130-render-qa"],/veto-charts-v131-local-ssr-smoke\.mjs/);
 assert.match(src,/\.output\/server\/index\.mjs/);
 assert.match(src,/127\.0\.0\.1/);
 assert.match(src,/\/api\/charts-memory",401/);
 assert.match(src,/\/api\/charts-server-health/);
 assert.match(src,/\/veto-charts\//);
 assert.match(src,/\/account\//);
 assert.match(src,/VETO_CHART_MEMORY_WRITE_ENABLED:"false"/);
 assert.match(src,/VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY:""/);
 assert.match(src,/SUPABASE_SERVICE_ROLE_KEY:""/);
 assert.doesNotMatch(src,/veto_chart_paper_control|createUser|signUp|insert\(|update\(|delete\(|\/orders\/|method:"POST"/i);
});
