import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const source=path=>readFileSync(resolve(root,path),"utf8");
const css=source("src/components/charts/veto-charts-v172-account-workspace.css");
const account=source("src/components/charts/veto-charts-account.tsx");
const paperCss=source("src/components/charts/veto-auto-paper-live.css");
const luminance=(hex)=>{
 const n=hex.replace("#","");
 const p=[0,2,4].map(i=>parseInt(n.slice(i,i+2),16)/255)
  .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return p[0]*.2126+p[1]*.7152+p[2]*.0722;
};
const contrast=(a,b)=>{
 const x=luminance(a),y=luminance(b);
 return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
};

test("signed-in account imports only its scoped VETO workspace theme",()=>{
 assert.match(account,/import "\.\/veto-charts-v172-account-workspace\.css"/);
 assert.match(css,/\.vc73-auth\.vc110-member-mode\s*\{/);
 assert.match(css,/\.vc73-auth\.vc111-auth\.vc110-member-mode \.vc73-frame/);
 assert.doesNotMatch(css,/(?:^|\n)\s*(?:body|:root)\s*\{/);
});
test("account workspace uses deep VETO burgundy, not obsolete salmon CTA",()=>{
 assert.match(css,/--vc172-red:#681A2B/);
 assert.match(css,/--vc172-red-ink:#D7A9B7/);
 assert.match(css,/\.vc111-resume-cta\s*\{[^}]*background:#681A2B/);
 assert.match(css,/\.vc111-resume-cta:hover\{background:#7E3044\}/);
 assert.doesNotMatch(css,/#(?:bb5b52|d7877d|ad534a|bd6057|c4685d|bc7971|c27e74|f0b0a9)/i);
});
test("brand CTA and dark-shell text/icon contrasts meet WCAG AA",()=>{
 assert.ok(contrast("#F5F5F6","#681A2B")>=4.5,
  "CTA white text needs minimum 4.5:1 on Burgundy");
 assert.ok(contrast("#D7A9B7","#121316")>=4.5,
  "light ink keeps icons and captions readable on graphite");
 assert.ok(contrast("#D7A9B7","#0A0A0C")>=4.5,
  "light ink remains readable on black");
 assert.match(css,/\.vc110-stats svg\{[^}]*color:var\(--vc172-red-ink\)/);
 assert.match(css,/\.vc110-shortcut>svg:first-child\{[^}]*color:var\(--vc172-red-ink\)/);
});
test("premium account surfaces keep reduced-motion and keyboard focus",()=>{
 assert.match(css,/background:linear-gradient\(118deg,rgba\(104,26,43,\.17\),#141518 42%,#141518\)/);
 assert.match(css,/\.vc111-resume-cta\s*\{[^}]*transition:background/);
 assert.match(css,/\.vc111-resume:hover\{[^}]*border-color:#57404A/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/\.vc111-mobile-nav :is\(button,a\):focus-visible/);
});
test("Fold-width account content does not force a min-content viewport overflow",()=>{
 assert.match(css,/@media\(max-width:375px\)/);
 assert.match(css,/\.vc111-shell,\s*\.vc73-auth\.vc111-auth\.vc110-member-mode \.vc111-content/);
 assert.match(css,/\.vc111-content > \*\{\s*box-sizing:border-box;min-width:0;max-width:100%/);
 assert.match(css,/@media\(max-width:700px\)\{/);
 assert.match(css,/\.vc111-resume-cta\{max-width:100%;box-sizing:border-box\}/);
});
test("embedded Paper retains document flow without changing its internal ledger",()=>{
 assert.match(paperCss,/\.v74-at-overlay\.v75-embedded\{/);
 assert.match(paperCss,/position:relative;inset:auto;z-index:auto;display:block/);
 assert.match(paperCss,/width:100%;max-width:100%;min-width:0;overflow:visible/);
 assert.match(paperCss,/\.v75-scroll-x\{[\s\S]*?max-width:100%;min-width:0/);
});
test("account warning/error accents remain explicitly distinct",()=>{
 assert.match(css,/\.vc73-alert\{\s*border-color:#9B515F/);
 assert.match(css,/\.vc125-pulse-retry\{[\s\S]*?min-height:44px/);
 assert.match(css,/\.vc125-pulse-retry:focus-visible\{/);
});


test("mobile five-tab dock fits translated labels inside each Fold viewport cell",()=>{
 assert.match(css,/\.vc111-mobile-nav\{\s*grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(css,/\.vc111-mobile-nav :is\(button,a\)\{[\s\S]*?box-sizing:border-box;min-width:0;max-width:100%/);
 assert.match(css,/\.vc111-mobile-nav :is\(button,a\)\{[\s\S]*?overflow-wrap:anywhere;line-height:1\.2/);
 assert.match(css,/\.vc112-mobile-more button svg,[\s\S]*?color:#D7A9B7/);
});

test("Fold Paper diagnostics are stacked without hiding equity, reasons or status",()=>{
 assert.match(paperCss,/P0 PAPER-LAYOUT-02 \/ source-readable Fold/);
 assert.match(paperCss,/@media\(max-width:430px\)\{/);
 assert.match(paperCss,/\.v75-engine-metrics\{\s*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(paperCss,/\.v75-engine-metrics>div:last-child\{\s*border-bottom:0/);
 assert.match(paperCss,/\.v75-live-chip>span\{[\s\S]*?overflow-wrap:anywhere;white-space:normal/);
 assert.match(paperCss,/\.v75-live-balance>div:nth-child\(3\)>strong,[\s\S]*?text-overflow:clip/);
 assert.match(paperCss,/\.v75-status-line>span\{\s*overflow:visible;text-overflow:clip;white-space:normal/);
 assert.match(paperCss,/@media\(max-width:375px\)\{\s*\[data-v75-forward-paper\] \.v75-stat-grid\{/);
});
test("Paper risk controls remain single-column throughout 440px settings drawer",()=>{
 assert.match(paperCss,/P0 PAPER-SETTINGS-03 \/ 440px drawer/);
 assert.match(paperCss,/\.v75-drawer \.v75-risk-choice\{\s*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(paperCss,/\.v75-drawer \.v75-risk-choice>button\{[\s\S]*?min-width:0;min-height:52px/);
 assert.match(paperCss,/\.v75-drawer \.v75-risk-choice>button b\{[\s\S]*?overflow-wrap:anywhere;white-space:normal/);
 assert.match(paperCss,/@media\(max-width:360px\)\{\s*\[data-v75-forward-paper\] \.v75-drawer \.v75-risk-choice>button\{/);
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/riskOptions\.map\(r=><button/);
 assert.match(paper,/onClick=\{\(\)=>setRisk\(r\)\}/);
 assert.match(paper,/aria-pressed=\{risk===r\}/);
 assert.match(paper,/p_risk:risk/);
});
