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
 for(const product of ["charts","ai","atlas","helix"]){
  assert.ok(workspaces.includes('data-pcc-product="'+product+'"'));
  assert.ok(css.includes('data-pcc-product="'+product+'"'));
 }
 assert.equal((workspaces.match(/className="pcc-product-emblem" aria-hidden="true"/g)||[]).length,4);
 assert.match(workspaces,/\{chartsProductSite&&<article className="pcc-workspace-card" data-pcc-product="atlas">/);
 assert.match(css,/:root\[data-veto-appearance="light"\] .vc73-auth.vc111-auth \[data-pcc-premium\]/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.doesNotMatch(css,/(?:^|\n)\s*(?:html|body|\*)\s*\{|overflow-x\s*:\s*hidden|url\(/);
 assert.match(account,/data-pcc-capital-source="manual" data-pcc-manual-capital="not-configured"/);
 assert.match(account,/data-pcc-risk-tool="live"/);
});

test("Titanium navigation groups cover each existing section exactly once; mobile selector remains intact",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 const raw=account.match(/const pccNavigationGroups = (\[.*\]) as const;/)?.[1];
 assert.ok(raw);
 const groups=JSON.parse(raw);
 const declared=[...account.matchAll(/\{id:"([^"]+)", en:/g)].map(x=>x[1]);
 const grouped=groups.flatMap(g=>g.ids);
 assert.equal(grouped.length,new Set(grouped).size);
 assert.deepEqual([...grouped].sort(),declared.sort());
 assert.match(account,/workspaceSections\.map/);
 assert.match(account,/aria-current=\{tab===id\?"page":undefined\}/);
});
test("Titanium overview and portfolio present verified values without new fetches",()=>{
 const overview=read("src/components/charts/veto-charts-member-command.tsx");
 const paper=read("src/components/charts/veto-paper-portfolio-summary.tsx");
 assert.ok(overview.indexOf('className="ve-account-links"')<overview.indexOf('className="pcc-financial-brief"'));
 assert.match(overview,/className="pcc-overview-decisions">\{decisionBrief\}/);
 assert.match(overview,/className="pcc-overview-paper">\{children\}/);
 assert.match(paper,/portfolio\?\.contributions\.reduce/);
 assert.match(paper,/Math\.abs\(row.change\)\/contributionMagnitude\*100/);
 assert.match(paper,/currency.format\(row.change\)/);
 assert.match(paper,/aria-hidden="true"><span style=\{\{width:width\+"%"\}\}/);
 assert.doesNotMatch(overview+paper,/Math.random|fetch\(|\.rpc\(/);
});

test("Titanium III uses measured portfolio marks and never presents unchecked membership as active",()=>{
 const paper=read("src/components/charts/veto-paper-portfolio-summary.tsx");
 const membership=read("src/components/charts/veto-charts-billing-dashboard.tsx");
 const css=read("src/components/charts/veto-pcc-premium.css");
 assert.match(paper,/className="pcc-equity-empty" role="status"/);
 assert.match(paper,/portfolio\.history\.length > 1/);
 assert.match(paper,/axisFormat\.format\(low\)/);
 assert.match(paper,/axisFormat\.format\(high\)/);
 assert.match(paper,/row\.slot - \(history\[i - 1\]\?\.slot \?\? -1\) === 60_000 \? "L" : "M"/);
 assert.match(paper,/new Date\(startAt\)\.toISOString\(\)/);
 assert.match(membership,/data-pcc-membership-state=\{loading\?"checking":"unverified"\}/);
 assert.match(membership,/data-pcc-membership-state=\{active\?"active":"inactive"\}/);
 assert.match(css,/@media\(min-width:701px\) and \(max-width:940px\)/);
 assert.match(css,/@media\(max-width:430px\)/);
 assert.match(css,/\.vc-paid\[data-pcc-membership-state="unverified"\] \.vc-paid-top/);
});
