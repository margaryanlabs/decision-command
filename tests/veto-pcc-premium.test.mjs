import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("personal account uses a scoped theme layer and real active page",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 const css=read("src/components/charts/veto-pcc-premium.css");
 assert.ok(account.indexOf('import "./veto-pcc-premium.css"')>account.indexOf('import "./veto-responsive-account.css"'));
 assert.match(account,/data-v111-member-shell data-pcc-premium/);
 assert.match(account,/shell.sections\[tab\]/);
 assert.match(css,/button\[aria-current="page"\]/);
 assert.match(css,/--vc172-bg:var\(--vi-bg\)/);
 assert.match(css,/:root\[data-veto-appearance="light"\]/);
 assert.match(css,/\.vi-member-select:not\(\[open\]\)>nav\{display:none\}/);
 assert.match(css,/padding-block-end:max\(24px,env\(safe-area-inset-bottom\)\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/overflow-x:auto;overscroll-behavior-x:contain/);
 assert.doesNotMatch(css,/^:root\s*\{/m);
});

test("Titanium differentiates the existing fourteen sections without changing theme scope or data authority",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 const workspaces=read("src/components/charts/veto-personal-workspaces.tsx");
 const css=read("src/components/charts/veto-pcc-premium.css").split("/* PCC TITANIUM / 01")[1];
 assert.ok(css);
 assert.match(account,/className="vc111-content" data-pcc-section=\{tab\}/);
 for(const section of ["overview","workspaces","portfolio","risk","journal","membership","watch","bots","watchlist","profile","cloud","exchange","quant","asset"]){
  assert.ok(account.includes('id:"'+section+'"'),section);
  assert.ok(css.includes('data-pcc-section="'+section+'"')||(section==="workspaces"&&css.includes(".pcc-workspaces-grid")),section);
 }
 for(const product of ["charts","ai","helix"]){
  assert.ok(workspaces.includes('data-pcc-product="'+product+'"'));
  assert.ok(css.includes('data-pcc-product="'+product+'"'));
 }
 assert.equal((workspaces.match(/className="pcc-product-emblem" aria-hidden="true"/g)||[]).length,3);
 assert.match(css,/:root\[data-veto-appearance="light"\] .vc73-auth.vc111-auth \[data-pcc-premium\]/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.doesNotMatch(css,/(?:^|\n)\s*(?:html|body|\*)\s*\{|overflow-x\s*:\s*hidden|url\(/);
 assert.match(account,/data-pcc-capital-source="manual" data-pcc-manual-capital="not-configured"/);
 assert.match(account,/data-pcc-risk-tool="live"/);
});
