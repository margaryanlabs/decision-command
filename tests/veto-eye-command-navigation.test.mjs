import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("EYE command navigation preserves destinations and points directly to Impact Graph",()=>{
 const p=read("src/components/charts/veto-eye-lite.tsx");
 const nav=p.slice(p.indexOf('className="vi-eye-index vel-command-nav"'),p.indexOf("</nav>",p.indexOf('className="vi-eye-index vel-command-nav"')));
 for(const id of ["eye-world-brief","eye-global","eye-intelligence-network","eye-research-tools","eye-market","eye-pulse","eye-impact","eye-lite-context","veto-eye-impact-research"])assert.ok(nav.includes('href="#'+id+'"'),id);
 assert.ok(nav.includes('to="/world-macro"'));assert.ok(nav.includes('to="/treasury-rates"'));
 assert.ok(nav.includes('className="vel-command-nav__more"'));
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
