import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eyeWorkspaceForAnchor} from "../src/domain/eye-workspace.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("EYE five workspaces preserve all legacy destinations and isolate active surface",()=>{
 const expected={"eye-world-brief":"overview","eye-global":"world","eye-intelligence-network":"markets","eye-research-tools":"analysis","eye-market":"markets","eye-pulse":"analysis","eye-impact":"news","eye-lite-context":"news","veto-eye-impact-research":"analysis","eye-council":"analysis"};
 for(const [id,workspace] of Object.entries(expected))assert.equal(eyeWorkspaceForAnchor(id),workspace);
 for(const id of ["unknown","__proto__","constructor",""])assert.equal(eyeWorkspaceForAnchor(id),null);
 const p=read("src/components/charts/veto-eye-lite.tsx");
 for(const id of Object.keys(expected))assert.ok(p.includes('href="#'+id+'"'),id);
 for(const workspace of new Set(Object.values(expected)))assert.ok(p.includes('data-eye-workspace="'+workspace+'" hidden={workspace!=="'+workspace+'"}'));
 assert.ok(p.includes('to="/world-macro"'));assert.ok(p.includes('to="/treasury-rates"'));
 assert.ok(p.includes('window.addEventListener("hashchange",fromHash)'));
 assert.ok(p.includes('window.removeEventListener("popstate",fromHash)'));
 assert.match(read("src/components/charts/veto-eye-workspace.css"),/\.vel-workspace-panel\[hidden\]\{display:none!important\}/);
});
test("freshness clock recomputes memoized EYE evidence without polling sources",()=>{
 const p=read("src/components/charts/veto-eye-lite.tsx"),m=read("src/components/charts/veto-eye-market-pulse.tsx"),h=read("src/components/charts/use-eye-evidence-clock.ts");
 for(const s of [p,m])assert.ok(s.includes("const evidenceNow=useEyeEvidenceClock();"));
 assert.ok(p.includes("marketState,evidenceNow,selectedMarket]"));
 assert.ok(m.includes("snapshotState,selectedMarket,evidenceNow]"));
 assert.ok(h.includes('document.visibilityState==="visible"'));
 assert.ok(h.includes('window.setInterval(tick,15000)'));
 assert.ok(h.includes('window.clearInterval(timer)'));
 assert.ok(h.includes('document.removeEventListener("visibilitychange",tick)'));
 assert.doesNotMatch(h,/fetch\(|\.rpc\(|getPublic/);
});

test("EYE navigation remains reachable and uses native fragment history",()=>{
 const p=read("src/components/charts/veto-eye-lite.tsx"),css=read("src/components/charts/veto-eye-workspace.css");
 assert.ok(p.includes('window.location.hash=id'));
 assert.ok(p.includes('window.location.hash="eye-lite-context"'));
 assert.doesNotMatch(p,/history\.pushState\(null/);
 assert.match(css,/\.vel-workspace-nav\{position:fixed/);
 assert.match(css,/env\(safe-area-inset-bottom\)/);
 assert.match(css,/\.vel-main\{padding-bottom:calc\(92px/);
});
