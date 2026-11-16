import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const moduleText=stripTypeScriptTypes(read("src/domain/veto-charts-account-route.ts"),{mode:"strip"});
const routes=await import("data:text/javascript,"+encodeURIComponent(moduleText));

test("VETO account ten tabs are stable links; untrusted views are rejected",()=>{
 const views=["overview","bots","watch","profile","watchlist","cloud",
              "journal","exchange","quant","membership"];
 for(const tab of views){
  const path=routes.accountHref(tab);
  assert.equal(routes.readAccountTab(path.split("?")[1]??""),tab);
 }
 assert.equal(routes.readAccountTab("?view=unknown"),"overview");
 assert.equal(routes.readAccountTab("?view=bots&view=membership"),"overview");
 assert.equal(routes.readAccountRun("?view=bots&run=run_ABC-123"),"run_ABC-123");
 assert.equal(routes.readAccountRun("?view=bots&run=a&run=b"),null);
 assert.equal(routes.readAccountRun("?view=exchange&run=a"),null);
});

test("OTP returnTo never accepts foreign, unexpected, or ambiguous destinations",()=>{
 for(const unsafe of ["https://evil.example","//evil.example","/\\evil.example","/unknown",
  "/billing?plan=RESEARCH","/billing?plan=HELIX&cycle=annual",
  "/billing?plan=PRO&plan=HELIX","/billing?plan=PRO&cycle=monthly&cycle=annual"]){
  assert.equal(routes.safeAuthReturn("/login","?returnTo="+encodeURIComponent(unsafe)),"/account");
 }
 assert.equal(routes.safeAuthReturn("/login",
  "?returnTo="+encodeURIComponent("/account?view=bots&run=qa_run_123")),
  "/account?view=bots&run=qa_run_123");
 assert.equal(routes.safeAuthReturn("/register",
  "?returnTo="+encodeURIComponent("/billing?plan=PRO&cycle=annual")),
  "/billing?plan=PRO&cycle=annual");
 assert.equal(routes.safeAuthReturn("/login",
  "?returnTo="+encodeURIComponent("/billing?plan=HELIX&cycle=monthly")),
  "/billing?plan=HELIX&cycle=monthly");
 assert.equal(routes.safeAuthReturn("/account","?view=journal"),"/account?view=journal");
});

test("authenticated account UI handles history and preserves OTP intent",()=>{
 const src=read("src/components/charts/veto-charts-account.tsx");
 assert.match(src,/window\.history\.pushState/);
 assert.match(src,/window\.addEventListener\("popstate"/);
 assert.match(src,/window\.location\.assign\(destination\)/);
 assert.match(src,/safeAuthReturn\(window\.location\.pathname,window\.location\.search\)/);
 assert.doesNotMatch(src,/setTab\("overview"\);\s*setNotice\("Email подтверждён/);
});

test("premium HELIX renewal is never downgraded to PRO or sold on generic readiness",()=>{
 const dash=read("src/components/charts/veto-charts-billing-dashboard.tsx");
 const pricing=read("src/components/charts/veto-charts-membership.tsx");
 assert.match(dash,/availablePlans\.includes\(renewalTier\)/);
 assert.match(dash,/renewalTier==="HELIX"\?"monthly":m!\.cycle/);
 assert.doesNotMatch(dash,/m\?\.tier==="PLUS"\?"PLUS":"PRO"/);
 assert.match(dash,/Автоматических списаний нет/);
 assert.match(pricing,/availablePlans\.includes\(plan\.id/);
 assert.match(pricing,/returnTo=/);
});

test("standard bot cards cannot impersonate four live strategies or overflow narrow phones",()=>{
 const component=read("src/components/charts/veto-helix-collection.tsx");
 const css=read("src/components/charts/veto-helix-collection.css");
 assert.match(component,/setSelectedStandardBot\(old=>old===b\.id\?null:b\.id\)/);
 assert.match(component,/selectedProtocol\?\<section/);
 assert.match(component,/aria-expanded=\{selectedStandardBot===b\.id\}/);
 assert.match(component,/t\.standardNote/);
 assert.doesNotMatch(component,/key=\{b\.id\} onClick=\{onPaper\}/);
 assert.match(css,/@media \(max-width:460px\)/);
 assert.match(css,/\.vhx-bot-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(css,/\.vhx-selected-strategy/);
});
