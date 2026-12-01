import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const root="src/components/charts/";
const css={
  global:read(root+"veto-responsive-global.css"),
  account:read(root+"veto-responsive-account.css"),
  terminal:read(root+"veto-responsive-terminal.css"),
  eye:read(root+"veto-responsive-eye.css"),
  community:read(root+"veto-responsive-community.css"),
  landing:read(root+"veto-responsive-landing.css"),
  commerce:read(root+"veto-responsive-commerce.css"),
};
const wired={
  global:"veto-charts-global-nav.tsx",
  account:"veto-charts-account.tsx",
  terminal:"veto-charts-experience.tsx",
  eye:"veto-eye-lite.tsx",
  community:"veto-charts-community.tsx",
  landing:"veto-charts-v86-landing.tsx",
};
test("all six VETO product surfaces import scoped hardening AFTER their legacy styling",()=>{
  for(const [surface,component] of Object.entries(wired)){
    const source=read(root+component);
    const cssImport='import "./veto-responsive-'+surface+'.css";';
    assert.equal(source.split(cssImport).length-1,1,component);
    const cssImports=source.split("\n").filter(line=>/^import "\.\/.*\.css";$/.test(line));
    // PCC-09 adds one deliberately scoped member-only theme layer after
    // responsive account rules. Keep the complete ordered suffix explicit;
    // all other product surfaces still require responsive hardening last.
    if(surface==="account"){
      const premiumImport='import "./veto-pcc-premium.css";';
      assert.equal(source.split(premiumImport).length-1,1,component);
      assert.deepEqual(cssImports.slice(-2),[cssImport,premiumImport],component);
      const premium=read(root+"veto-pcc-premium.css");
      assert.match(premium,/\[data-pcc-premium\]/);
      assert.doesNotMatch(premium,/^:root\s*\{/m);
    }else if(surface==="eye"){
      // Workspace-specific responsive layer must follow the legacy scanner
      // hardening so navigation safe-area and light-mode overrides win.
      const workspaceImport='import "./veto-eye-workspace.css";';
      assert.equal(source.split(workspaceImport).length-1,1,component);
      assert.deepEqual(cssImports.slice(-2),[cssImport,workspaceImport],component);
      const workspace=read(root+"veto-eye-workspace.css");
      assert.ok(workspace.includes(".vel-shell .vel-workspace-panel[hidden]"));
      assert.ok(!workspace.split("\n").some(line=>line.trimStart().startsWith(":root")));
    }else assert.equal(cssImports.at(-1),cssImport,component);
  }
});
test("Fold-width global menu preserves language control and keyboard reachable scroll",()=>{
  assert.match(css.global,/@media\(max-width:1120px\)/);
  assert.match(css.global,/\.vc-global-nav__links \{display:none\}/);
  assert.match(css.global,/max-block-size:100dvh/);
  assert.match(css.global,/overflow-y:auto/);
  assert.match(css.global,/safe-area-inset-right/);
  assert.match(css.global,/@media\(max-height:480px\) and \(orientation:landscape\)/);
  assert.match(read(root+"veto-charts-global-nav.tsx"),/onCancel=\{event =>/);
});
test("account keeps 44px-plus controls, clear auth fields and bottom safe area",()=>{
  assert.match(css.account,/padding-block-end:calc\(108px \+ env\(safe-area-inset-bottom/);
  assert.match(css.account,/\.vc111-mobile-nav :is\(button,a\)/);
  assert.match(css.account,/min-block-size:50px/);
  assert.match(css.account,/font-size:max\(16px,1em\)/);
  assert.match(css.account,/\.vc210-bot-modes \{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css.account,/\.vc110-stats,/);
  assert.match(css.account,/\.vc-ex-order-row/);
});
test("chart never transforms its price canvas and makes risk inputs reflow",()=>{
  assert.match(css.terminal,/\.v17-price-canvas/);
  assert.doesNotMatch(css.terminal,/\.v17-price-canvas[^\n]*\{[^}]*transform\s*:/);
  assert.match(css.terminal,/\.v125-risk-fields \{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css.terminal,/\.v18-chart-caption>strong/);
  assert.match(css.terminal,/max-block-size:min\(60dvh/);
  assert.match(css.terminal,/overscroll-behavior:contain/);
});
test("Eye scanner is a genuinely labeled stacked data card at Fold width",()=>{
  const market=read(root+"veto-eye-market-lens.tsx");
  for(const label of ['data-label={ru?"Цена":"Price"}','data-label={ru?"24 ч":"24h"}','data-label={ru?"Объём":"Volume"}'])
    assert.ok(market.includes(label),label);
  assert.match(css.eye,/\.vel-market-browser\[hidden\] \{display:none!important\}/);
  assert.match(css.eye,/\.vel-market-select>span::before/);
  assert.match(css.eye,/content:attr\(data-label\)/);
  assert.match(css.eye,/\.vel-market-directory-head \{display:none\}/);
  assert.match(css.eye,/max-block-size:min\(55dvh,440px\)/);
  assert.match(market,/percent\(item\.change24hPct\)/);
  assert.match(market,/eyeUsdCompact\(item\.volume24hUsd,ru\)/);
});
test("Community dialog content/steps remain reachable at 320px and mobile landscape",()=>{
  assert.match(css.community,/\.vcom-studio-actions :is\(button,a\)/);
  assert.match(css.community,/max-block-size:calc\(100dvh - env\(safe-area-inset-top/);
  assert.match(css.community,/\.vcom-studio-steps \{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css.community,/max-height:500px/);
  const community=read(root+"veto-charts-community.tsx");
  assert.match(community,/role="dialog" aria-modal="true"/);
});
test("international landing CTAs and pricing copy wrap without hiding content",()=>{
  assert.match(css.landing,/\.vl-hero \.vl-actions,/);
  assert.match(css.landing,/overflow-wrap:anywhere/);
  assert.match(css.landing,/\.vl-plan-list>li/);
  assert.match(css.landing,/max-width:360px/);
});
test("all requested viewport widths map to a mobile, tablet or desktop strategy",()=>{
  const widths=[320,360,375,390,430,600,700,820,1024,1440];
  const ranges=[
    {from:0,to:350,kind:"Fold narrow"},
    {from:351,to:430,kind:"phone"},
    {from:431,to:700,kind:"mobile"},
    {from:701,to:1120,kind:"tablet/Fold unfolded"},
    {from:1121,to:Infinity,kind:"desktop"},
  ];
  assert.deepEqual(widths.map(width=>ranges.filter(x=>width>=x.from&&width<=x.to).length),widths.map(()=>1));
  assert.match(css.global,/max-width:1120px/);
  assert.match(css.account,/max-width:430px/);
  assert.match(css.terminal,/max-width:390px/);
  assert.match(css.eye,/max-width:430px/);
  assert.match(css.community,/max-width:375px/);
  assert.match(css.landing,/max-width:360px/);
});
test("no app-wide overflow masking, style scope escape or forbidden accent is introduced",()=>{
  for(const [name,source] of Object.entries(css)){
    assert.doesNotMatch(source,/(?:^|\n)\s*(?:html|body|\*)\s*\{[^}]*overflow-x\s*:\s*hidden/);
    assert.doesNotMatch(source,/(?:#f0f|#ff0|#f80|#f0a)/i,name);
    assert.ok(!/!important\s*;?\s*\n?\s*\.?v17-price-canvas/.test(source),name);
  }
});

test("Pricing and billing wire content-safe commerce stylesheet after existing rules",()=>{
  for(const file of ["veto-charts-membership.tsx","veto-charts-billing-checkout.tsx"]){
    const imports=read(root+file).split("\n").filter(line=>/^import "\.\/.*\.css";$/.test(line));
    assert.equal(imports.at(-1),'import "./veto-responsive-commerce.css";');
  }
  assert.match(css.commerce,/\.vc-money-table-wrap/);
  assert.match(css.commerce,/overflow-x:auto/);
  assert.match(css.commerce,/\.vc-billing-address code/);
  assert.match(css.commerce,/word-break:break-word/);
  assert.match(css.commerce,/\.vc-billing-segments \{display:grid/);
  assert.match(css.commerce,/\.vc-billing-card \{padding:16px 13px;overflow:visible/);
  assert.match(css.commerce,/\.vc-billing-address button \{min-inline-size:44px;min-block-size:44px/);
});

test("Exchange modal fits Fold landscape with focusable close, inputs and actions intact",()=>{
  const source=read(root+"veto-charts-live-trading-lab.tsx");
  assert.match(source,/className="vc-ex-modal-backdrop"/);
  assert.match(source,/className="vc-ex-modal" role="dialog" aria-modal="true"/);
  assert.match(source,/clearSensitive\(\)/);
  assert.match(css.account,/max-height:500px/);
  assert.match(css.account,/\.vc-ex-modal \{max-block-size:calc\(100dvh - 12px\)/);
  assert.match(css.account,/\.vc-ex-modal>header>button \{min-inline-size:44px;min-block-size:44px\}/);
  assert.match(css.account,/\.vc-ex-modal-actions button \{min-block-size:44px/);
  assert.match(css.account,/overscroll-behavior:contain/);
});

test("real browser matrix tests 16 routes and interactive critical controls",()=>{
  const source=read("tests/veto-charts-responsive-browser.mjs");
  for(const path of ["/","/veto-charts","/account","/eye-lite","/community","/pricing",
    "/billing","/risk-check","/academy","/academy/book","/academy/foundation",
    "/academy/professional","/academy/quantitative","/support","/login","/register"])
    assert.ok(source.includes('path:"'+path+'"'),path);
  assert.match(source,/page\.keyboard\.press\("Escape"\)/);
  assert.match(source,/modal\.waitFor\(\{state:"hidden"/);
  assert.match(source,/\.vel-market-select>span\[data-label\]/);
  assert.match(source,/picker\.selectOption\("ja"\)/);
  assert.match(source,/route\.abort\("blockedbyclient"\)/);
});


test("professional comparison and risk controls reflow without masking or transforming charts",()=>{
 const professional=read(root+"veto-chart-professional-review.css");
 const start=professional.indexOf("/* Professional review only: let controls reflow");
 assert.ok(start>0);
 const rules=professional.slice(start);
 assert.match(rules,/grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
 assert.match(rules,/max-width:390px/);
 assert.match(rules,/\.vc-chart-comparison-pane header\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(rules,/pointer:coarse/);
 assert.match(rules,/min-block-size:44px/);
 assert.match(rules,/\[data-position-draft-review\]/);
 assert.match(rules,/border-inline-start:3px solid #681A2B/);
 assert.match(rules,/:focus-visible/);
 assert.doesNotMatch(rules,/overflow\s*:\s*hidden|overflow-x\s*:\s*hidden|transform\s*:/);
});
