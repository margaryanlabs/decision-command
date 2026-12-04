import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("account never presents device-wide last chart as private owner history",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.doesNotMatch(account,/VETO_CLOUD_WORKSPACE_KEY|VETO_CLOUD_THEME_KEY|captureLocalChartPreset/);
 assert.match(account,/lastSymbol=\{null\}\s+lastInterval=\{null\}/);
});
test("memory refresh preserves same-owner state and revokes other-owner snapshot",()=>{
 const source=read("src/components/charts/veto-charts-prospective-memory.tsx");
 assert.match(source,/if\(next!==null&&next===observedOwner.current\)return/);
 assert.match(source,/event==="SIGNED_OUT"\?null/);
 assert.match(source,/observedOwner.current=verifiedOwner/);
 assert.match(source,/if\(next&&\(ownerId===undefined\|\|next===ownerId\)\)reloadTimer/);
});
test("required PCC test suite participates in the existing render gate",()=>{
 const scripts=JSON.parse(read("package.json")).scripts;
 assert.match(scripts["build:charts-render"],/npm run typecheck:charts && npm run test:pcc && npm run test:charts-ux-staging/);
 const bundle = "build:charts-server-v124:bundle";
 assert.ok(scripts["build:charts-server-v124"].split(" && ").includes("npm run " + bundle));
 assert.ok(scripts["qa:charts-v134-candidate:offline"].split(" && ").includes("npm run " + bundle));
 assert.match(scripts[bundle],/npm run typecheck:charts && npm run test:pcc && npm run test:charts-memory/);
 assert.match(scripts["qa:charts-v134-candidate"],/npm run build:charts-server-v124/);
 for(const name of ["private-memory","session-mutations","workspaces","financial-brief","ai-handoff","capital-performance","risk-attention","membership","premium","release-boundary"])assert.ok(scripts["test:pcc"].includes("tests/veto-pcc-"+name+".test.mjs"));
});
